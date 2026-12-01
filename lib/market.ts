import { apiMode } from "./coingecko";
import { median } from "./format";
import { bucketize, cohortHalfLifeSec, countBins, kmMedian } from "./metrics";
import {
  attachSnapshots,
  fetchTradesFor,
  launchpadStats,
  loadPoolList,
  mergePools,
  pickTapePools,
  toExitStats,
} from "./pools";
import type { ExitObservation, MarketReport, Pool } from "./types";

const VENUES = ["pump-fun", "pumpswap", "raydium", "meteora", "orca", "moonshot"];
const LIST_TTL = 8 * 60 * 1000;

const MEGA_WINDOWS: { min: number; max: number }[] = [
  { min: 0, max: 1 },
  { min: 1, max: 6 },
  { min: 6, max: 24 },
  { min: 24, max: 168 },
];

type Cache = { at: number; report: MarketReport };
let memory: Cache | null = null;
let inflight: Promise<MarketReport> | null = null;

function pullSize(): { pages: number; megaPages: number; tapes: number } {
  const mode = apiMode();
  if (mode.megafilter) return { pages: 10, megaPages: 4, tapes: 12 };
  if (mode.official) return { pages: 2, megaPages: 0, tapes: 4 };
  return { pages: 1, megaPages: 0, tapes: 3 };
}

async function pullPages(
  path: string,
  pages: number,
  now: number,
  groups: Pool[][],
  failures: string[],
  markStale: () => void,
): Promise<void> {
  for (let page = 1; page <= pages; page += 1) {
    const url = `${path}${path.includes("?") ? "&" : "?"}page=${page}`;
    try {
      const loaded = await loadPoolList(url, true, now, LIST_TTL);
      if (loaded.stale) markStale();
      if (!loaded.pools.length) return;
      groups.push(loaded.pools);
      if (loaded.pools.length < 10) return;
    } catch (error) {
      failures.push(`${path.split("?")[0]} page ${page}: ${error instanceof Error ? error.message : "request failed"}`);
      return;
    }
  }
  if (pages > 2) {
    failures.push(`${path.split("?")[0]} still had a full last page. CoinGecko may have more.`);
  }
}

async function build(): Promise<MarketReport> {
  const now = Date.now();
  const mode = apiMode();
  const size = pullSize();
  const notes: string[] = [];
  const failures: string[] = [];
  let stale = false;
  const groups: Pool[][] = [];
  const markStale = () => {
    stale = true;
  };

  await pullPages("/networks/solana/new_pools", size.pages, now, groups, failures, markStale);
  for (const venue of VENUES) {
    await pullPages(`/networks/solana/dexes/${venue}/pools`, size.pages, now, groups, failures, markStale);
  }

  let trending: Pool[] = [];
  try {
    const loaded = await loadPoolList("/networks/solana/trending_pools?page=1", true, now, LIST_TTL);
    if (loaded.stale) stale = true;
    trending = loaded.pools;
    if (loaded.pools.length) groups.push(loaded.pools);
    if (size.pages > 2 && loaded.pools.length >= 10) {
      await pullPages("/networks/solana/trending_pools", size.pages, now, groups, failures, markStale);
    }
  } catch (error) {
    notes.push(`Trending pools did not load: ${error instanceof Error ? error.message : "request failed"}`);
  }

  if (mode.megafilter) {
    for (const window of MEGA_WINDOWS) {
      const path =
        `/pools/megafilter?networks=solana&sort=pool_created_at_desc` +
        `&pool_created_hour_min=${window.min}&pool_created_hour_max=${window.max}`;
      await pullPages(`${path}&include=base_token,quote_token,dex`, size.megaPages, now, groups, failures, markStale);
    }
    await pullPages(
      "/pools/megafilter?networks=solana&sort=h24_volume_usd_desc&reserve_in_usd_min=1000&include=base_token,quote_token,dex",
      size.megaPages,
      now,
      groups,
      failures,
      markStale,
    );
  }

  const pools = mergePools(groups);
  if (pools.length < 20) {
    throw new Error(
      failures[0] ?? "CoinGecko returned too few Solana pools to compute a half-life. Wait a minute and refresh.",
    );
  }

  if (!mode.official) {
    notes.push("No API key is set, so this is the public API. A key in .env walks every page the Analyst plan allows.");
  }
  const realFailures = failures.filter((line) => !line.includes("still had a full last page"));
  const capped = failures.filter((line) => line.includes("still had a full last page"));
  if (realFailures.length) {
    notes.push(
      `${realFailures.length} list ${realFailures.length === 1 ? "request" : "requests"} did not load and ${realFailures.length === 1 ? "was" : "were"} left out of this pull.`,
    );
  }
  if (capped.length) {
    notes.push("Some venue lists were still full on the last page CoinGecko would serve in one pull.");
  }

  await attachSnapshots(pools);
  const buckets = bucketize(pools);
  const halfLifeSec = cohortHalfLifeSec(buckets, 8) ?? cohortHalfLifeSec(buckets, 5);

  const featured = pickTapePools(pools, size.tapes);
  const tapes = [];
  for (const pool of featured) {
    try {
      const trades = await fetchTradesFor(pool);
      if (trades.length) tapes.push(toExitStats(pool, trades, now));
    } catch (error) {
      notes.push(`Trades for ${pool.baseSymbol} did not load: ${error instanceof Error ? error.message : "request failed"}`);
    }
  }

  const allExits: ExitObservation[] = tapes.flatMap((tape) => tape.exits);
  const buyers = tapes.reduce((sum, tape) => sum + tape.buyers, 0);
  const exited = tapes.reduce((sum, tape) => sum + tape.exited, 0);
  const stillIn = tapes.reduce((sum, tape) => sum + tape.stillIn, 0);
  const timed = [
    ...allExits.map((exit) => ({ time: exit.exitSec, event: true })),
    ...tapes.flatMap((tape) => tape.holding.map((hold) => ({ time: hold.holdSec, event: false }))),
  ];

  const report: MarketReport = {
    fetchedAt: new Date(now).toISOString(),
    stale,
    source: mode.source,
    official: mode.official,
    megafilter: mode.megafilter && failures.every((line) => !line.includes("megafilter")),
    pools: pools.sort((a, b) => (b.volume.h24 ?? 0) - (a.volume.h24 ?? 0)),
    survivalPools: pools.length,
    buckets,
    halfLifeSec,
    byLaunchpad: launchpadStats(pools),
    tapes,
    trending: trending.slice(0, 12),
    marketExit: {
      medianExitSec: median(allExits.map((exit) => exit.exitSec)),
      kmMedianExitSec: kmMedian(timed),
      buyers,
      exited,
      stillIn,
      pools: tapes.length,
      bins: countBins(allExits),
      fastest: [...allExits].sort((a, b) => a.exitSec - b.exitSec).slice(0, 12),
    },
    notes,
  };

  if (halfLifeSec == null) {
    notes.push("More than half the pools in every age group with enough data are still above $1,000.");
  }
  return report;
}

export async function getMarket(options?: { force?: boolean }): Promise<MarketReport> {
  if (!options?.force && memory && Date.now() - memory.at < 300_000) return memory.report;
  if (!options?.force && inflight) return inflight;
  inflight = build()
    .then((report) => {
      memory = { at: Date.now(), report };
      return report;
    })
    .finally(() => {
      inflight = null;
    });
  return inflight;
}
