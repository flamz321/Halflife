import { cgRootGet } from "./coingecko";
import { num } from "./format";
import type { RwaCopy, RwaGap, RwaQuote } from "./types";

const QUOTE_TTL = 10 * 60 * 1000;
const DEPTH = 4;
/** Copies under this 24-hour volume do not set the gap. A dead listing can print a wild price. */
const TRADED_VOLUME = 50_000;

const CHAIN_LABEL: Record<string, string> = {
  solana: "Solana",
  ethereum: "Ethereum",
  "binance-smart-chain": "BNB Chain",
  "arbitrum-one": "Arbitrum",
  "optimistic-ethereum": "Optimism",
  "the-open-network": "TON",
  hyperevm: "HyperEVM",
  hyperliquid: "Hyperliquid",
  robinhood: "Robinhood",
  mantle: "Mantle",
  base: "Base",
  ink: "Ink",
  "x-layer": "X Layer",
};

export function isRwaId(id: string): boolean {
  return /^[a-z0-9-]{1,80}$/.test(id);
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

function asRows(body: unknown): Record<string, unknown>[] {
  return Array.isArray(body) ? body.filter((row) => row && typeof row === "object") as Record<string, unknown>[] : [];
}

function imageUrl(value: unknown): string | null {
  if (typeof value === "string" && value.startsWith("http")) return value;
  const record = asRecord(value);
  if (!record) return null;
  const large = record.large;
  const small = record.small;
  const thumb = record.thumb;
  if (typeof large === "string") return large;
  if (typeof small === "string") return small;
  if (typeof thumb === "string") return thumb;
  return null;
}

function chainName(id: string): string {
  return CHAIN_LABEL[id] || id;
}

function quoteFromMarket(row: Record<string, unknown>): RwaQuote | null {
  if (typeof row.id !== "string") return null;
  const market = asRecord(row.tokenized_market_data);
  return {
    id: row.id,
    image: imageUrl(row.image),
    price: num(market?.current_price),
    change24h: num(market?.price_change_percentage_24h),
    volume: num(market?.total_volume),
  };
}

function coinById(body: unknown): Map<string, Record<string, unknown>> {
  const map = new Map<string, Record<string, unknown>>();
  for (const row of asRows(body)) {
    if (typeof row.id === "string") map.set(row.id, row);
  }
  return map;
}

function copiesFrom(tokens: unknown, coins: Map<string, Record<string, unknown>>): RwaCopy[] {
  if (!Array.isArray(tokens)) return [];
  const copies: RwaCopy[] = [];
  for (const token of tokens) {
    const row = asRecord(token);
    if (!row || typeof row.id !== "string") continue;
    const platforms = asRecord(row.platforms) ?? {};
    const issuer = asRecord(row.issuer_details);
    const coin = coins.get(row.id);
    const chains = Object.keys(platforms)
      .filter((key) => key !== "solana" && typeof platforms[key] === "string" && platforms[key])
      .map(chainName);
    const solana = typeof platforms.solana === "string" ? platforms.solana : null;
    copies.push({
      coinId: row.id,
      symbol: String(row.symbol || coin?.symbol || "").toUpperCase(),
      name: String(row.name || coin?.name || row.id),
      issuer: typeof issuer?.name === "string" ? issuer.name : "Unknown issuer",
      price: num(coin?.current_price),
      volume: num(coin?.total_volume),
      change24h: num(coin?.price_change_percentage_24h),
      image: imageUrl(coin?.image),
      solana,
      chains,
    });
  }
  copies.sort((a, b) => (b.volume ?? -1) - (a.volume ?? -1));
  return copies;
}

function pricedCopies(copies: RwaCopy[]): RwaCopy[] {
  return copies.filter((copy) => copy.price != null && copy.price > 0);
}

function extremes(copies: RwaCopy[]): { dear: RwaCopy; cheap: RwaCopy; gapPct: number } | null {
  if (copies.length < 2) return null;
  const dear = copies.reduce((best, copy) => ((copy.price ?? 0) > (best.price ?? 0) ? copy : best));
  const cheap = copies.reduce((best, copy) => ((copy.price ?? 0) < (best.price ?? 0) ? copy : best));
  if (!cheap.price || dear.price == null) return null;
  return { dear, cheap, gapPct: ((dear.price - cheap.price) / cheap.price) * 100 };
}

export function tradedCopies(asset: { copies: RwaCopy[] }): RwaCopy[] {
  return pricedCopies(asset.copies).filter((copy) => (copy.volume ?? 0) >= TRADED_VOLUME);
}

export function priceBasis(asset: { copies: RwaCopy[] }): number | null {
  const traded = tradedCopies(asset);
  const pool = traded.length ? traded : pricedCopies(asset.copies);
  if (!pool.length) return null;
  return Math.min(...pool.map((copy) => copy.price!));
}

function median(values: number[]): number | null {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function withGap(base: Omit<RwaGap, "gapPct" | "traded" | "dearIssuer" | "cheapIssuer" | "leader" | "stray" | "offScale">): RwaGap {
  const priced = pricedCopies(base.copies);
  const active = priced.filter((copy) => (copy.volume ?? 0) >= TRADED_VOLUME);
  const pool = active.length >= 2 ? active : priced;
  const mid = median(pool.map((copy) => copy.price!));
  const core = mid == null ? [] : pool.filter((copy) => Math.abs(copy.price! - mid) / mid <= 0.15);
  const useCore = core.length >= 2;
  const span = extremes(useCore ? core : pool);
  const comparable = span != null && span.gapPct <= 50;
  const reference = comparable ? span.cheap.price : mid;
  let stray: RwaGap["stray"] = null;
  let offScale = 0;
  if (reference) {
    for (const copy of priced) {
      if (copy.price == null) continue;
      if (useCore && core.includes(copy)) continue;
      const gapPct = ((copy.price - reference) / reference) * 100;
      if (Math.abs(gapPct) >= 50) {
        offScale += 1;
        continue;
      }
      if (Math.abs(gapPct) >= 1 && (copy.volume ?? 0) < TRADED_VOLUME) {
        if (!stray || Math.abs(gapPct) > Math.abs(stray.gapPct)) stray = { issuer: copy.issuer, gapPct };
      }
    }
  }
  const leader = [...base.copies].sort((a, b) => (b.volume ?? 0) - (a.volume ?? 0)).find((copy) => (copy.volume ?? 0) > 0);
  return {
    ...base,
    gapPct: comparable ? span.gapPct : null,
    traded: useCore && active.length >= 2,
    dearIssuer: comparable ? span.dear.issuer : null,
    cheapIssuer: comparable ? span.cheap.issuer : null,
    leader: leader?.issuer ?? null,
    stray,
    offScale,
  };
}

async function loadCoins(ids: string[]): Promise<Map<string, Record<string, unknown>>> {
  const unique = [...new Set(ids)].slice(0, 80);
  if (!unique.length) return new Map();
  try {
    const { body } = await cgRootGet(
      `/coins/markets?vs_currency=usd&ids=${unique.join(",")}&per_page=250&price_change_percentage=24h&precision=full`,
      QUOTE_TTL,
    );
    return coinById(body);
  } catch {
    return new Map();
  }
}

function gapFromDetail(body: unknown, coins: Map<string, Record<string, unknown>>): RwaGap | null {
  const row = asRecord(body);
  if (!row || typeof row.id !== "string" || typeof row.name !== "string") return null;
  const market = asRecord(row.tokenized_market_data);
  return withGap({
    id: row.id,
    symbol: String(row.symbol || "").toUpperCase(),
    name: row.name,
    assetType: typeof row.asset_type === "string" ? row.asset_type : "other",
    image: imageUrl(row.image),
    price: num(market?.current_price),
    change24h: num(market?.price_change_percentage_24h),
    volume: num(market?.total_volume),
    copies: copiesFrom(row.tokens, coins),
  });
}

/** Logos and onchain prices for the catalog cards currently on screen. */
export async function loadRwaQuotes(ids: string[]): Promise<RwaQuote[]> {
  const clean = [...new Set(ids.filter(isRwaId))].slice(0, 24);
  if (!clean.length) return [];
  const { body } = await cgRootGet(
    `/rwas/markets?ids=${clean.join(",")}&per_page=250&price_change_percentage=24h`,
    QUOTE_TTL,
  );
  return asRows(body).map(quoteFromMarket).filter((row): row is RwaQuote => row != null);
}

/** One name, every issuer token, and the price gap between the copies. */
export async function loadRwaGap(id: string): Promise<RwaGap | null> {
  if (!isRwaId(id)) return null;
  const { body } = await cgRootGet(`/rwas/${id}?tokens=true&tokenized_market_data=true`, QUOTE_TTL);
  const row = asRecord(body);
  const tokenIds = Array.isArray(row?.tokens)
    ? row.tokens.map((token) => asRecord(token)?.id).filter((tokenId): tokenId is string => typeof tokenId === "string")
    : [];
  const coins = await loadCoins(tokenIds);
  return gapFromDetail(body, coins);
}

/**
 * The busiest tokenized names, each opened into its issuer copies.
 * This is the reading: same company, more than one token, how far the prices sit apart.
 */
export async function loadCopyBoard(): Promise<RwaGap[]> {
  const { body } = await cgRootGet(
    `/rwas/markets?order=volume_desc&per_page=${DEPTH}&page=1&price_change_percentage=24h`,
    QUOTE_TTL,
  );
  const quotes = asRows(body).map(quoteFromMarket).filter((row): row is RwaQuote => row != null);
  const details: { quote: RwaQuote; tokens: unknown }[] = [];
  for (const quote of quotes) {
    try {
      const { body: detail } = await cgRootGet(`/rwas/${quote.id}?tokens=true`, QUOTE_TTL);
      details.push({ quote, tokens: asRecord(detail)?.tokens });
    } catch {
      details.push({ quote, tokens: [] });
    }
  }
  const rows = asRows(body);
  const coins = await loadCoins(
    details.flatMap((detail) =>
      Array.isArray(detail.tokens)
        ? detail.tokens.map((token) => asRecord(token)?.id).filter((id): id is string => typeof id === "string")
        : [],
    ),
  );
  return details
    .map(({ quote, tokens }, index) => {
      const row = rows[index];
      return withGap({
        id: quote.id,
        symbol: String(row?.symbol || "").toUpperCase(),
        name: typeof row?.name === "string" ? row.name : quote.id,
        assetType: typeof row?.asset_type === "string" ? row.asset_type : "other",
        image: quote.image || imageUrl(row?.image),
        price: quote.price,
        change24h: quote.change24h,
        volume: quote.volume,
        copies: copiesFrom(tokens, coins),
      });
    })
    .sort((a, b) => (b.gapPct ?? -1) - (a.gapPct ?? -1));
}
