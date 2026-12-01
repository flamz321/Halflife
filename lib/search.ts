import { isSolanaAddress } from "./solana";
import { loadPoolList } from "./pools";
import type { Pool } from "./types";

/** Any Solana pool CoinGecko will look up: a mint, or a name. */
export async function searchSolanaPools(query: string): Promise<Pool[]> {
  const q = query.trim();
  if (q.length < 2 || q.length > 80) return [];
  const now = Date.now();
  if (isSolanaAddress(q)) {
    const loaded = await loadPoolList(`/networks/solana/tokens/${q}/pools?page=1`, true, now, 60_000);
    return loaded.pools;
  }
  const loaded = await loadPoolList(
    `/search/pools?query=${encodeURIComponent(q)}&network=solana`,
    true,
    now,
    60_000,
  );
  return loaded.pools;
}
