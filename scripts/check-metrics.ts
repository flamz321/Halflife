import { candleHalfLife, kmMedian, priceHalfLifeSec, cohortHalfLifeSec, bucketize, reserveHalfLifeSec } from "../lib/metrics";

function assert(condition: unknown, message: string) {
  if (!condition) throw new Error(message);
}

const quick = priceHalfLifeSec({ m5: -80 });
assert(quick != null && quick < 5 * 60, `m5 -80% should halve inside 5 minutes, got ${quick}`);

const between = priceHalfLifeSec({ m5: -20, h1: -60 });
assert(
  between != null && between > 5 * 60 && between < 60 * 60,
  `half-life should sit between 5m and 60m, got ${between}`,
);

assert(priceHalfLifeSec({ m5: 10, h1: 4, h6: 2, h24: 1 }) == null, "a rising price has no half-life");
assert(priceHalfLifeSec({}) == null, "missing changes have no half-life");

const mostlyGone = kmMedian([
  { time: 10, event: true },
  { time: 10, event: true },
  { time: 10, event: true },
  { time: 10, event: true },
  { time: 100, event: false },
  { time: 100, event: false },
]);
assert(mostlyGone === 10, `KM median of a fast exit should be 10s, got ${mostlyGone}`);

const stillIn = kmMedian([
  { time: 10, event: true },
  { time: 50, event: false },
  { time: 50, event: false },
  { time: 50, event: false },
  { time: 50, event: false },
  { time: 50, event: false },
]);
assert(stillIn == null, "KM median stays open when most buyers are still holding");

const buckets = bucketize([
  ...Array.from({ length: 20 }, () => ({ ageSec: 10 * 60, reserveUsd: 5_000 })),
  ...Array.from({ length: 20 }, () => ({ ageSec: 4 * 3600, reserveUsd: 100 })),
]);
const half = cohortHalfLifeSec(buckets, 8);
assert(half != null && half > 0.25 * 3600 && half < 6 * 3600, `cohort half-life out of range: ${half}`);

const fit = reserveHalfLifeSec([
  { t: 0, reserve: 8_000 },
  { t: 600, reserve: 4_000 },
  { t: 1200, reserve: 2_000 },
  { t: 1800, reserve: 1_000 },
]);
assert(fit != null && Math.abs(fit - 600) < 30, `exponential reserve half-life should be ~600s, got ${fit}`);

const fromHigh = candleHalfLife([
  { time: 0, high: 1, close: 1 },
  { time: 60, high: 4, close: 3.5 },
  { time: 120, high: 3, close: 1.5 },
  { time: 180, high: 2, close: 1.2 },
]);
assert(fromHigh.halfLifeSec === 60, `candle half-life should be 60s, got ${fromHigh.halfLifeSec}`);
assert(fromHigh.drawdown != null && fromHigh.drawdown < 0, "drawdown should be negative");

console.log("metrics ok");
