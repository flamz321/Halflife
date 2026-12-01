import { median } from "./format";
import type { AgeBucket, ExitBin, ExitObservation, HoldObservation } from "./types";

/** A pool still has real liquidity at or above this USD reserve. */
export const ALIVE_RESERVE_USD = 1000;

export const BUCKETS: { label: string; minH: number; maxH: number }[] = [
  { label: "0–15m", minH: 0, maxH: 0.25 },
  { label: "15–60m", minH: 0.25, maxH: 1 },
  { label: "1–3h", minH: 1, maxH: 3 },
  { label: "3–6h", minH: 3, maxH: 6 },
  { label: "6–12h", minH: 6, maxH: 12 },
  { label: "12–24h", minH: 12, maxH: 24 },
  { label: "1–3d", minH: 24, maxH: 72 },
  { label: "3–7d", minH: 72, maxH: 168 },
  { label: "7–30d", minH: 168, maxH: 720 },
  { label: "30d+", minH: 720, maxH: Infinity },
];

const PRICE_HORIZONS: { key: "m5" | "h1" | "h6" | "h24"; minutes: number }[] = [
  { key: "m5", minutes: 5 },
  { key: "h1", minutes: 60 },
  { key: "h6", minutes: 360 },
  { key: "h24", minutes: 1440 },
];

export const EXIT_BINS: { label: string; maxSec: number }[] = [
  { label: "≤30s", maxSec: 30 },
  { label: "30–60s", maxSec: 60 },
  { label: "1–2m", maxSec: 120 },
  { label: "2–5m", maxSec: 300 },
  { label: "5–15m", maxSec: 900 },
  { label: "15–60m", maxSec: 3600 },
  { label: "1h+", maxSec: Infinity },
];

/**
 * How long ago the price was double the current price, using CoinGecko's
 * nested percent-change windows. Null when the price has not halved in 24h,
 * or when it rose.
 */
export function priceHalfLifeSec(
  priceChange: Partial<Record<"m5" | "h1" | "h6" | "h24", number>>,
): number | null {
  const points: { minutes: number; ratio: number }[] = [];
  for (const { key, minutes } of PRICE_HORIZONS) {
    const pct = priceChange[key];
    if (pct == null || !Number.isFinite(pct)) continue;
    points.push({ minutes, ratio: 1 + pct / 100 });
  }
  if (!points.length) return null;

  let prevT = 0;
  let prevR = 1;
  for (const point of points) {
    if (point.ratio <= 0) return point.minutes * 60;
    if (point.ratio <= 0.5 && prevR > 0.5) {
      const a = Math.log(prevR);
      const b = Math.log(Math.max(point.ratio, 1e-9));
      const denom = b - a;
      const frac = denom === 0 ? 1 : (Math.log(0.5) - a) / denom;
      const minutes = prevT + (point.minutes - prevT) * Math.min(1, Math.max(0, frac));
      return Math.max(1, minutes * 60);
    }
    prevT = point.minutes;
    prevR = point.ratio;
  }
  return null;
}

export type TimedObs = { time: number; event: boolean };

/**
 * Kaplan–Meier median. `event` is a completed exit. A censored row is a buyer
 * still holding, timed at how long they have held. Returns null when survival
 * stays above 50%.
 */
export function kmMedian(obs: TimedObs[]): number | null {
  if (!obs.length) return null;
  const times = [...new Set(obs.map((o) => o.time))].sort((a, b) => a - b);
  let atRisk = obs.length;
  let survival = 1;
  for (const time of times) {
    let died = 0;
    let censored = 0;
    for (const row of obs) {
      if (row.time !== time) continue;
      if (row.event) died += 1;
      else censored += 1;
    }
    if (atRisk > 0 && died > 0) {
      survival *= 1 - died / atRisk;
      if (survival <= 0.5) return time;
    }
    atRisk -= died + censored;
    if (atRisk <= 0) break;
  }
  return null;
}

export function bucketize(
  pools: { ageSec: number; reserveUsd: number }[],
): AgeBucket[] {
  return BUCKETS.map((bucket) => {
    const rows = pools.filter((pool) => {
      const hours = pool.ageSec / 3600;
      return hours >= bucket.minH && hours < bucket.maxH;
    });
    const alive = rows.filter((pool) => pool.reserveUsd >= ALIVE_RESERVE_USD).length;
    return {
      ...bucket,
      midH: Number.isFinite(bucket.maxH) ? (bucket.minH + bucket.maxH) / 2 : bucket.minH + 24,
      n: rows.length,
      alive,
      rate: rows.length ? alive / rows.length : null,
      medianReserve: median(rows.map((pool) => pool.reserveUsd)),
    };
  });
}

/** First time survival crosses 50%, interpolated between bucket midpoints. */
export function cohortHalfLifeSec(buckets: AgeBucket[], minN = 8): number | null {
  const usable = buckets.filter((bucket) => bucket.n >= minN && bucket.rate != null);
  for (let i = 0; i < usable.length; i += 1) {
    const rate = usable[i].rate as number;
    if (rate > 0.5) continue;
    if (i === 0) {
      const bucket = usable[0];
      if (bucket.minH > 0) return Math.max(60, bucket.minH * 3600);
      const span = bucket.midH - bucket.minH;
      if (rate >= 1 || span <= 0) return 60;
      const frac = (1 - 0.5) / (1 - rate);
      const hours = span * Math.min(1, Math.max(0, frac));
      return Math.max(60, hours * 3600);
    }
    const prev = usable[i - 1];
    const prevRate = prev.rate as number;
    const denom = rate - prevRate;
    const frac = Math.abs(denom) < 1e-9 ? 1 : (0.5 - prevRate) / denom;
    const hours = prev.midH + (usable[i].midH - prev.midH) * Math.min(1, Math.max(0, frac));
    return Math.max(60, hours * 3600);
  }
  return null;
}

export function countBins(exits: { exitSec: number }[]): ExitBin[] {
  return EXIT_BINS.map((bin, index) => {
    const min = index === 0 ? 0 : EXIT_BINS[index - 1].maxSec;
    const count = exits.filter((exit) => exit.exitSec > min && exit.exitSec <= bin.maxSec).length;
    // The first bin is inclusive of 0.
    const adjusted =
      index === 0
        ? exits.filter((exit) => exit.exitSec <= bin.maxSec).length
        : count;
    return { label: bin.label, maxSec: bin.maxSec, count: adjusted };
  });
}

export function reserveHalfLifeSec(snaps: { t: number; reserve: number }[]): number | null {
  const pts = snaps.filter((snap) => snap.reserve > 0).sort((a, b) => a.t - b.t);
  if (pts.length < 4) return null;
  const span = pts[pts.length - 1].t - pts[0].t;
  if (span < 5 * 60) return null;
  const n = pts.length;
  let sumT = 0;
  let sumY = 0;
  let sumTT = 0;
  let sumTY = 0;
  for (const pt of pts) {
    const y = Math.log(pt.reserve);
    sumT += pt.t;
    sumY += y;
    sumTT += pt.t * pt.t;
    sumTY += pt.t * y;
  }
  const denom = n * sumTT - sumT * sumT;
  if (Math.abs(denom) < 1e-6) return null;
  const slope = (n * sumTY - sumT * sumY) / denom;
  if (slope >= -1e-8) return null;
  const half = Math.LN2 / -slope;
  if (!Number.isFinite(half) || half <= 0) return null;
  return half;
}

export function candleHalfLife(candles: { time: number; high: number; close: number }[]): {
  halfLifeSec: number | null;
  drawdown: number | null;
} {
  if (candles.length < 2) return { halfLifeSec: null, drawdown: null };
  let peakIndex = 0;
  for (let i = 1; i < candles.length; i += 1) {
    if (candles[i].high > candles[peakIndex].high) peakIndex = i;
  }
  const peak = candles[peakIndex].high;
  const last = candles[candles.length - 1].close;
  if (!(peak > 0) || !(last >= 0)) return { halfLifeSec: null, drawdown: null };
  const drawdown = last / peak - 1;
  const half = peak / 2;
  for (let i = peakIndex + 1; i < candles.length; i += 1) {
    if (candles[i].close <= half) {
      return { halfLifeSec: Math.max(1, candles[i].time - candles[peakIndex].time), drawdown };
    }
  }
  return { halfLifeSec: null, drawdown };
}

export function summarizeExits(input: {
  poolAddress: string;
  poolName: string;
  baseSymbol: string;
  trades: { t: number; wallet: string; kind: "buy" | "sell"; volumeUsd: number }[];
  now: number;
}): {
  buyers: number;
  exited: number;
  stillIn: number;
  medianExitSec: number | null;
  kmMedianExitSec: number | null;
  sellUsd: number;
  buyUsd: number;
  netExitUsdPerMin: number | null;
  windowSec: number | null;
  exits: ExitObservation[];
  holding: HoldObservation[];
} {
  const byWallet = new Map<string, { buys: { t: number; volumeUsd: number }[]; sells: { t: number; volumeUsd: number }[] }>();
  let sellUsd = 0;
  let buyUsd = 0;
  let minT = Infinity;
  let maxT = -Infinity;
  for (const trade of input.trades) {
    if (!trade.wallet) continue;
    minT = Math.min(minT, trade.t);
    maxT = Math.max(maxT, trade.t);
    if (trade.kind === "sell") sellUsd += trade.volumeUsd;
    else buyUsd += trade.volumeUsd;
    const row = byWallet.get(trade.wallet) ?? { buys: [], sells: [] };
    row[trade.kind === "sell" ? "sells" : "buys"].push({ t: trade.t, volumeUsd: trade.volumeUsd });
    byWallet.set(trade.wallet, row);
  }

  const exits: ExitObservation[] = [];
  const holding: HoldObservation[] = [];
  const timed: TimedObs[] = [];

  for (const [wallet, row] of byWallet) {
    if (!row.buys.length) continue;
    row.buys.sort((a, b) => a.t - b.t);
    row.sells.sort((a, b) => a.t - b.t);
    const firstBuy = row.buys[0];
    const sell = row.sells.find((item) => item.t >= firstBuy.t);
    if (sell) {
      const exitSec = Math.max(0, (sell.t - firstBuy.t) / 1000);
      exits.push({
        wallet,
        exitSec,
        volumeUsd: sell.volumeUsd,
        poolAddress: input.poolAddress,
        poolName: input.poolName,
        baseSymbol: input.baseSymbol,
      });
      timed.push({ time: exitSec, event: true });
    } else {
      const holdSec = Math.max(0, (input.now - firstBuy.t) / 1000);
      holding.push({
        wallet,
        holdSec,
        volumeUsd: firstBuy.volumeUsd,
        poolAddress: input.poolAddress,
        poolName: input.poolName,
        baseSymbol: input.baseSymbol,
      });
      timed.push({ time: holdSec, event: false });
    }
  }

  const spanMin = Number.isFinite(minT) && maxT > minT ? (maxT - minT) / 60_000 : null;
  const netPerMin = spanMin && spanMin > 0 ? (sellUsd - buyUsd) / spanMin : null;

  return {
    buyers: exits.length + holding.length,
    exited: exits.length,
    stillIn: holding.length,
    medianExitSec: median(exits.map((exit) => exit.exitSec)),
    kmMedianExitSec: kmMedian(timed),
    sellUsd,
    buyUsd,
    netExitUsdPerMin: netPerMin,
    windowSec: Number.isFinite(minT) && maxT >= minT ? Math.max(0, (maxT - minT) / 1000) : null,
    exits,
    holding,
  };
}
