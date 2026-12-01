import { cgGet, cgRootGet } from "./coingecko";
import { num } from "./format";
import type { RwaAsset, RwaSummary, TokenFacts, WalletPnl } from "./types";

function attr(body: unknown): Record<string, unknown> {
  if (!body || typeof body !== "object") return {};
  const data = (body as { data?: { attributes?: unknown } }).data;
  const attributes = data && typeof data === "object" ? data.attributes : null;
  return attributes && typeof attributes === "object" ? (attributes as Record<string, unknown>) : {};
}

function mapValue(record: unknown, mint: string): number | null {
  if (!record || typeof record !== "object") return null;
  const entries = Object.entries(record as Record<string, unknown>);
  const hit = entries.find(([key]) => key.toLowerCase() === mint.toLowerCase()) ?? entries[0];
  return hit ? num(hit[1]) : null;
}

function flag(value: unknown): boolean | null {
  if (typeof value !== "string") return null;
  const text = value.trim().toLowerCase();
  if (text === "no" || text === "none" || text === "null") return true;
  if (text === "yes") return false;
  return text.length > 0 ? false : null;
}

export async function loadTokenFacts(mint: string): Promise<TokenFacts | null> {
  const [info, price] = await Promise.all([
    cgGet(`/networks/solana/tokens/${mint}/info`).then((result) => result.body).catch(() => null),
    cgGet(`/simple/networks/solana/token_price/${mint}?include_24hr_price_change=true`)
      .then((result) => result.body)
      .catch(() => null),
  ]);
  if (!info && !price) return null;
  const infoAttr = attr(info);
  const priceAttr = attr(price);
  const holders = infoAttr.holders;
  const holderCount =
    holders && typeof holders === "object" ? num((holders as { count?: unknown }).count) : num(holders);
  return {
    priceUsd: mapValue(priceAttr.token_prices, mint),
    change24h: mapValue(priceAttr.h24_price_change_percentage, mint),
    gtScore: num(infoAttr.gt_score),
    holders: holderCount,
    mintRevoked: flag(infoAttr.mint_authority),
    freezeRevoked: flag(infoAttr.freeze_authority),
  };
}

function pickUsd(body: unknown, names: string[]): number | null {
  return walk(body, names, 0);
}

function walk(node: unknown, names: string[], depth: number): number | null {
  if (!node || typeof node !== "object" || depth > 6) return null;
  if (Array.isArray(node)) {
    for (const item of node.slice(0, 8)) {
      const hit = walk(item, names, depth + 1);
      if (hit != null) return hit;
    }
    return null;
  }
  const record = node as Record<string, unknown>;
  for (const name of names) {
    if (name in record) {
      const value = num(record[name]);
      if (value != null) return value;
    }
  }
  for (const value of Object.values(record)) {
    const hit = walk(value, names, depth + 1);
    if (hit != null) return hit;
  }
  return null;
}

export async function loadWalletPnl(address: string): Promise<WalletPnl | null> {
  const { body } = await cgGet(`/networks/solana/wallets/${address}/pnl`);
  const pnl: WalletPnl = {
    totalUsd: pickUsd(body, ["total_pnl_usd", "total_pnl", "pnl_usd"]),
    realizedUsd: pickUsd(body, ["realized_pnl_usd", "realized_pnl"]),
    unrealizedUsd: pickUsd(body, ["unrealized_pnl_usd", "unrealized_pnl"]),
  };
  if (pnl.totalUsd == null && pnl.realizedUsd == null && pnl.unrealizedUsd == null) return null;
  return pnl;
}

export async function loadRwaSummary(): Promise<RwaSummary | null> {
  const { body } = await cgRootGet("/rwas/list");
  if (!Array.isArray(body)) return null;
  const rows = body.filter((row) => row && typeof row === "object") as {
    id?: string;
    symbol?: string;
    name?: string;
    asset_type?: string;
  }[];
  const assets: RwaAsset[] = rows
    .filter((row) => row.id && row.name && row.symbol)
    .map((row) => ({
      id: row.id as string,
      symbol: (row.symbol as string).toUpperCase(),
      name: row.name as string,
      assetType: row.asset_type || "other",
    }));
  if (!assets.length) return null;
  const count = (type: string) => assets.filter((row) => row.assetType === type).length;
  return {
    total: assets.length,
    stocks: count("stock"),
    etfs: count("etf"),
    commodities: count("commodity"),
    assets,
  };
}
