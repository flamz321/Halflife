import { cgGet } from "./coingecko";
import { loadTokenFacts } from "./facts";
import { candleHalfLife, reserveHalfLifeSec } from "./metrics";
import { fetchTradesFor, parseCandles, parsePools, toExitStats } from "./pools";
import { recordSnapshots } from "./snapshots";
import type { PoolDetail } from "./types";

export async function getPoolDetail(address: string): Promise<PoolDetail | null> {
  const now = Date.now();
  let poolPayload: unknown;
  try {
    const loaded = await cgGet(`/networks/solana/pools/${address}?include=base_token,quote_token,dex`);
    poolPayload = loaded.body;
  } catch (error) {
    const status = typeof error === "object" && error && "status" in error ? Number(error.status) : 0;
    if (status === 404) return null;
    throw error;
  }

  const pools = parsePools(poolPayload, now, false);
  const pool = pools[0];
  if (!pool) return null;

  const [tradesResult, minuteResult, hourResult, store, facts] = await Promise.all([
    fetchTradesFor(pool).catch(() => []),
    cgGet(`/networks/solana/pools/${address}/ohlcv/minute?aggregate=5&limit=120&currency=usd&token=base`)
      .then((result) => parseCandles(result.body))
      .catch(() => []),
    cgGet(`/networks/solana/pools/${address}/ohlcv/hour?aggregate=1&limit=72&currency=usd&token=base`)
      .then((result) => parseCandles(result.body))
      .catch(() => []),
    recordSnapshots([{ address: pool.address, reserveUsd: pool.reserveUsd, priceUsd: pool.priceUsd }]),
    pool.baseAddress ? loadTokenFacts(pool.baseAddress).catch(() => null) : Promise.resolve(null),
  ]);
  const snaps = store[pool.address] ?? [];
  pool.snapshotCount = snaps.length;
  pool.liquidityHalfLifeSec = reserveHalfLifeSec(snaps);

  const useMinute = pool.ageSec < 36 * 3600 && minuteResult.length >= 2;
  const candles = useMinute ? minuteResult : hourResult.length ? hourResult : minuteResult;
  const fromHigh = candleHalfLife(candles.map((candle) => ({ time: candle.time, high: candle.high, close: candle.close })));

  return {
    pool,
    tape: tradesResult.length ? toExitStats(pool, tradesResult, now) : null,
    candles,
    candleTimeframe: useMinute ? "minute" : "hour",
    priceHalfLifeFromHighSec: fromHigh.halfLifeSec,
    drawdownFromHigh: fromHigh.drawdown,
    snaps: snaps.map((snap) => ({ t: snap.t, reserve: snap.reserve })),
    facts,
  };
}
