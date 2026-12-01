import { median, num } from "./format";
import { cgGet, CoinGeckoError } from "./coingecko";
import {
  ALIVE_RESERVE_USD,
  bucketize,
  cohortHalfLifeSec,
  countBins,
  priceHalfLifeSec,
  summarizeExits,
} from "./metrics";
import { halfLifeFromStore, recordSnapshots } from "./snapshots";
import type { ExitStats, Pool, TxWindow } from "./types";

type JsonApi = {
  data?: JsonItem | JsonItem[];
  included?: JsonItem[];
};

type JsonItem = {
  id?: string;
  type?: string;
  attributes?: Record<string, unknown>;
  relationships?: Record<string, { data?: { id?: string; type?: string } | null }>;
};

const WINDOWS = ["m5", "m15", "m30", "h1", "h6", "h24"] as const;

export function launchpadOf(dex: string): { id: string; name: string } {
  const value = dex.toLowerCase();
  if (value.includes("pump-fun") || value === "pumpfun") return { id: "pump-fun", name: "Pump.fun" };
  if (value.includes("pumpswap")) return { id: "pumpswap", name: "PumpSwap" };
  if (value.includes("launchlab")) return { id: "launchlab", name: "LaunchLab" };
  if (value.includes("raydium")) return { id: "raydium", name: "Raydium" };
  if (value.includes("meteora")) return { id: "meteora", name: "Meteora" };
  if (value.includes("orca")) return { id: "orca", name: "Orca" };
  if (!value) return { id: "other", name: "Other" };
  return { id: value, name: dex };
}

function asItems(data: JsonItem | JsonItem[] | undefined): JsonItem[] {
  if (!data) return [];
  return Array.isArray(data) ? data : [data];
}

function relId(item: JsonItem, name: string): string {
  const id = item.relationships?.[name]?.data?.id;
  return typeof id === "string" ? id : "";
}

function windowMap(raw: unknown, numeric: true): Partial<Record<(typeof WINDOWS)[number], number>>;
function windowMap(raw: unknown, numeric: false): Partial<Record<(typeof WINDOWS)[number], TxWindow>>;
function windowMap(raw: unknown, numeric: boolean) {
  const out: Record<string, number | TxWindow> = {};
  if (!raw || typeof raw !== "object") return out;
  for (const key of WINDOWS) {
    const value = (raw as Record<string, unknown>)[key];
    if (numeric) {
      const n = num(value);
      if (n != null) out[key] = n;
      continue;
    }
    if (!value || typeof value !== "object") continue;
    const row = value as Record<string, unknown>;
    out[key] = {
      buys: num(row.buys) ?? 0,
      sells: num(row.sells) ?? 0,
      buyers: num(row.buyers) ?? 0,
      sellers: num(row.sellers) ?? 0,
    };
  }
  return out;
}

export function parsePools(payload: unknown, now: number, survival: boolean): Pool[] {
  const body = payload as JsonApi;
  const tokens = new Map<string, Record<string, unknown>>();
  const dexes = new Map<string, Record<string, unknown>>();
  for (const item of body.included ?? []) {
    if (!item?.id || !item.attributes) continue;
    if (item.type === "token") tokens.set(item.id, item.attributes);
    if (item.type === "dex") dexes.set(item.id, item.attributes);
  }

  const pools: Pool[] = [];
  for (const item of asItems(body.data)) {
    if (item.type && item.type !== "pool") continue;
    const attr = item.attributes ?? {};
    const address = String(attr.address ?? "");
    const createdAt = String(attr.pool_created_at ?? "");
    const created = Date.parse(createdAt);
    if (!address || !Number.isFinite(created)) continue;

    const dexId = relId(item, "dex");
    const dexAttr = dexes.get(dexId);
    const dexName = typeof dexAttr?.name === "string" ? dexAttr.name : dexId;
    const launchpad = launchpadOf(dexName || dexId);
    const base = tokens.get(relId(item, "base_token"));
    const quote = tokens.get(relId(item, "quote_token"));
    const priceChange = windowMap(attr.price_change_percentage, true);
    const volume = windowMap(attr.volume_usd, true);
    const tx = windowMap(attr.transactions, false);
    const h1 = tx.h1;
    const pressure =
      h1 && h1.buys + h1.sells > 0 ? h1.sells / (h1.buys + h1.sells) : null;
    const reserveUsd = num(attr.reserve_in_usd) ?? 0;

    pools.push({
      address,
      name: String(attr.name ?? base?.symbol ?? "Unknown"),
      dex: dexName || dexId || "Unknown",
      launchpadId: launchpad.id,
      launchpad: launchpad.name,
      createdAt,
      ageSec: Math.max(0, (now - created) / 1000),
      reserveUsd,
      fdvUsd: num(attr.fdv_usd),
      priceUsd: num(attr.base_token_price_usd),
      priceChange,
      volume,
      tx,
      baseSymbol: typeof base?.symbol === "string" && base.symbol ? base.symbol : String(attr.name ?? "TOKEN").split("/")[0].trim(),
      quoteSymbol: typeof quote?.symbol === "string" && quote.symbol ? quote.symbol : "SOL",
      baseAddress: typeof base?.address === "string" ? base.address : relId(item, "base_token").replace(/^solana_/, ""),
      quoteAddress: typeof quote?.address === "string" ? quote.address : "",
      image: typeof base?.image_url === "string" ? base.image_url : null,
      coinId: typeof base?.coingecko_coin_id === "string" ? base.coingecko_coin_id : null,
      alive: reserveUsd >= ALIVE_RESERVE_USD,
      sellPressureH1: pressure,
      priceHalfLifeSec: priceHalfLifeSec(priceChange),
      survival,
      liquidityHalfLifeSec: null,
      snapshotCount: 0,
    });
  }
  return pools;
}

export type RawTrade = { t: number; wallet: string; kind: "buy" | "sell"; volumeUsd: number };

export function parseTrades(payload: unknown, baseAddress: string): RawTrade[] {
  const body = payload as JsonApi;
  const trades: RawTrade[] = [];
  for (const item of asItems(body.data)) {
    const attr = item.attributes ?? {};
    const t = Date.parse(String(attr.block_timestamp ?? ""));
    if (!Number.isFinite(t)) continue;
    const wallet = String(attr.tx_from_address ?? "");
    let kind: "buy" | "sell" | null = attr.kind === "buy" || attr.kind === "sell" ? attr.kind : null;
    if (!kind && baseAddress) {
      const to = String(attr.to_token_address ?? "");
      const from = String(attr.from_token_address ?? "");
      if (to === baseAddress) kind = "buy";
      else if (from === baseAddress) kind = "sell";
    }
    if (!kind) continue;
    trades.push({
      t,
      wallet,
      kind,
      volumeUsd: Math.max(0, num(attr.volume_in_usd) ?? 0),
    });
  }
  trades.sort((a, b) => a.t - b.t);
  return trades;
}

export function parseCandles(payload: unknown): { time: number; open: number; high: number; low: number; close: number; volume: number }[] {
  const body = payload as { data?: { attributes?: { ohlcv_list?: unknown[] } } };
  const list = body.data?.attributes?.ohlcv_list;
  if (!Array.isArray(list)) return [];
  const candles = [];
  for (const row of list) {
    if (!Array.isArray(row) || row.length < 6) continue;
    const [time, open, high, low, close, volume] = row.map((value) => num(value));
    if (time == null || open == null || high == null || low == null || close == null) continue;
    const seconds = time > 10_000_000_000 ? time / 1000 : time;
    candles.push({ time: seconds, open, high, low, close, volume: volume ?? 0 });
  }
  candles.sort((a, b) => a.time - b.time);
  return candles;
}

export function toExitStats(pool: Pool, trades: RawTrade[], now: number): ExitStats {
  const summary = summarizeExits({
    poolAddress: pool.address,
    poolName: pool.name,
    baseSymbol: pool.baseSymbol,
    trades,
    now,
  });
  return {
    poolAddress: pool.address,
    poolName: pool.name,
    baseSymbol: pool.baseSymbol,
    trades: trades.length,
    windowSec: summary.windowSec,
    buyers: summary.buyers,
    exited: summary.exited,
    stillIn: summary.stillIn,
    medianExitSec: summary.medianExitSec,
    kmMedianExitSec: summary.kmMedianExitSec,
    sellUsd: summary.sellUsd,
    buyUsd: summary.buyUsd,
    netExitUsdPerMin: summary.netExitUsdPerMin,
    exits: summary.exits,
    holding: summary.holding,
    bins: countBins(summary.exits),
  };
}

export async function loadPoolList(
  path: string,
  survival: boolean,
  now: number,
  ttlMs = 180_000,
): Promise<{ pools: Pool[]; stale: boolean }> {
  const withInclude = `${path}${path.includes("?") ? "&" : "?"}include=base_token,quote_token,dex`;
  try {
    const { body, stale } = await cgGet(withInclude, ttlMs);
    return { pools: parsePools(body, now, survival), stale };
  } catch (error) {
    if (error instanceof CoinGeckoError && (error.status === 400 || error.status === 404)) {
      const { body, stale } = await cgGet(path, ttlMs);
      return { pools: parsePools(body, now, survival), stale };
    }
    throw error;
  }
}

export function mergePools(groups: Pool[][]): Pool[] {
  const map = new Map<string, Pool>();
  for (const group of groups) {
    for (const pool of group) {
      const prev = map.get(pool.address);
      if (!prev) {
        map.set(pool.address, pool);
        continue;
      }
      map.set(pool.address, {
        ...prev,
        ...pool,
        image: pool.image || prev.image,
        baseSymbol: pool.baseSymbol || prev.baseSymbol,
        coinId: pool.coinId || prev.coinId,
        survival: prev.survival || pool.survival,
      });
    }
  }
  return [...map.values()];
}

/** Trade tapes for the exit clock: the busiest pools and the newest ones that are actually trading. */
export function pickTapePools(pools: Pool[], limit = 8): Pool[] {
  const traded = pools.filter((pool) => {
    const tx = pool.tx.h1 ?? pool.tx.m5;
    return tx && tx.buys + tx.sells >= 6 && pool.reserveUsd >= 200;
  });
  const busy = [...traded].sort((a, b) => (b.volume.h24 ?? 0) - (a.volume.h24 ?? 0));
  const newest = [...traded].sort((a, b) => a.ageSec - b.ageSec);
  const chosen: Pool[] = [];
  const seen = new Set<string>();
  const take = (list: Pool[], count: number) => {
    for (const pool of list) {
      if (chosen.length >= limit || count <= 0) return;
      if (seen.has(pool.address)) continue;
      seen.add(pool.address);
      chosen.push(pool);
      count -= 1;
    }
  };
  take(busy, Math.ceil(limit * 0.6));
  take(newest, limit);
  return chosen;
}

export function launchpadStats(pools: Pool[]) {
  const groups = new Map<string, Pool[]>();
  for (const pool of pools) {
    const list = groups.get(pool.launchpadId) ?? [];
    list.push(pool);
    groups.set(pool.launchpadId, list);
  }
  return [...groups.entries()]
    .map(([id, rows]) => {
      const buckets = bucketize(rows);
      const alive = rows.filter((pool) => pool.alive).length;
      return {
        id,
        name: rows[0]?.launchpad ?? id,
        n: rows.length,
        alive,
        survival: rows.length ? alive / rows.length : null,
        halfLifeSec: rows.length >= 12 ? cohortHalfLifeSec(buckets, 5) : null,
        medianReserve: median(rows.map((pool) => pool.reserveUsd)),
      };
    })
    .sort((a, b) => b.n - a.n);
}

export async function attachSnapshots(pools: Pool[]): Promise<void> {
  const store = await recordSnapshots(
    pools.map((pool) => ({ address: pool.address, reserveUsd: pool.reserveUsd, priceUsd: pool.priceUsd })),
  );
  for (const pool of pools) {
    const fit = halfLifeFromStore(store, pool.address);
    pool.snapshotCount = fit.count;
    pool.liquidityHalfLifeSec = fit.sec;
  }
}

export async function fetchTradesFor(pool: Pool): Promise<RawTrade[]> {
  const { body } = await cgGet(`/networks/solana/pools/${pool.address}/trades`);
  return parseTrades(body, pool.baseAddress);
}
