import { createHash } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";

const PUBLIC_BASE = "https://api.geckoterminal.com/api/v2";
const CACHE_DIR = path.join(process.cwd(), ".cache", "cg");
const STALE_MS = 15 * 60 * 1000;

/** Public and demo keys are about 30 calls a minute. An Analyst key can go much faster, which is how a full venue walk fits. */
function gapMs(): number {
  const key = process.env.COINGECKO_API_KEY?.trim();
  const tier = (process.env.COINGECKO_API_TIER || "").toLowerCase();
  if (!key || tier === "demo") return 2100;
  return 280;
}

type Envelope = { savedAt: number; stale: boolean; body: unknown };

let queue: Promise<unknown> = Promise.resolve();
let lastAt = 0;

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function apiMode(): { official: boolean; megafilter: boolean; source: string } {
  const key = process.env.COINGECKO_API_KEY?.trim();
  const tier = (process.env.COINGECKO_API_TIER || "").toLowerCase();
  if (!key) {
    return {
      official: false,
      megafilter: false,
      source: "CoinGecko onchain API (GeckoTerminal)",
    };
  }
  if (tier === "demo") {
    return { official: true, megafilter: false, source: "CoinGecko Demo API" };
  }
  return { official: true, megafilter: true, source: "CoinGecko API" };
}

function endpoint(): { base: string; headers: Record<string, string> } {
  const key = process.env.COINGECKO_API_KEY?.trim();
  const tier = (process.env.COINGECKO_API_TIER || "").toLowerCase();
  const headers: Record<string, string> = {
    Accept: "application/json;version=20230302",
    "User-Agent": "halflife-hackathon/1.0",
  };
  if (!key) return { base: PUBLIC_BASE, headers };
  if (tier === "demo") {
    headers["x-cg-demo-api-key"] = key;
    return { base: "https://api.coingecko.com/api/v3/onchain", headers };
  }
  headers["x-cg-pro-api-key"] = key;
  return { base: "https://pro-api.coingecko.com/api/v3/onchain", headers };
}

function cachePath(url: string) {
  const hash = createHash("sha1").update(url).digest("hex");
  return path.join(CACHE_DIR, `${hash}.json`);
}

async function readCache(url: string): Promise<Envelope | null> {
  try {
    const raw = await readFile(cachePath(url), "utf8");
    const parsed = JSON.parse(raw) as Envelope;
    if (!parsed || typeof parsed.savedAt !== "number") return null;
    return parsed;
  } catch {
    return null;
  }
}

async function writeCache(url: string, body: unknown) {
  await mkdir(CACHE_DIR, { recursive: true });
  const file = cachePath(url);
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
  const payload: Envelope = { savedAt: Date.now(), stale: false, body };
  await writeFile(tmp, JSON.stringify(payload));
  await rename(tmp, file);
}

async function paced<T>(task: () => Promise<T>): Promise<T> {
  const run = queue.then(async () => {
    const wait = Math.max(0, gapMs() - (Date.now() - lastAt));
    if (wait) await sleep(wait);
    lastAt = Date.now();
    return task();
  });
  queue = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

export class CoinGeckoError extends Error {
  status: number;
  constructor(message: string, status = 0) {
    super(message);
    this.status = status;
  }
}

/**
 * GET a CoinGecko onchain path. Fresh cache is returned without a network
 * call. A 429 or network failure falls back to a cached body up to 15 minutes
 * old and marks it stale.
 */
export async function cgGet(pathAndQuery: string, ttlMs = 180_000): Promise<{ body: unknown; stale: boolean }> {
  const { base, headers } = endpoint();
  const url = `${base}${pathAndQuery.startsWith("/") ? pathAndQuery : `/${pathAndQuery}`}`;
  const cached = await readCache(url);
  if (cached && Date.now() - cached.savedAt < ttlMs) {
    return { body: cached.body, stale: false };
  }

  try {
    const body = await paced(async () => {
      let lastError: Error | null = null;
      for (let attempt = 0; attempt < 2; attempt += 1) {
        const response = await fetch(url, {
          headers,
          cache: "no-store",
          signal: AbortSignal.timeout(12_000),
        });
        if (response.status === 429 || response.status >= 500) {
          lastError = new CoinGeckoError(`CoinGecko returned ${response.status} for ${pathAndQuery}`, response.status);
          await sleep(4000);
          continue;
        }
        if (!response.ok) {
          throw new CoinGeckoError(`CoinGecko returned ${response.status} for ${pathAndQuery}`, response.status);
        }
        return (await response.json()) as unknown;
      }
      throw lastError ?? new CoinGeckoError(`CoinGecko failed for ${pathAndQuery}`);
    });
    await writeCache(url, body);
    return { body, stale: false };
  } catch (error) {
    if (cached && Date.now() - cached.savedAt < STALE_MS) {
      return { body: cached.body, stale: true };
    }
    throw error;
  }
}

/** CoinGecko REST paths that are not under /onchain, such as /rwas/list. */
export async function cgRootGet(pathAndQuery: string, ttlMs = 180_000): Promise<{ body: unknown; stale: boolean }> {
  const key = process.env.COINGECKO_API_KEY?.trim();
  const tier = (process.env.COINGECKO_API_TIER || "").toLowerCase();
  const headers: Record<string, string> = { Accept: "application/json", "User-Agent": "halflife-hackathon/1.0" };
  let base = "https://api.coingecko.com/api/v3";
  if (key && tier !== "demo") {
    headers["x-cg-pro-api-key"] = key;
    base = "https://pro-api.coingecko.com/api/v3";
  } else if (key && tier === "demo") {
    headers["x-cg-demo-api-key"] = key;
  }
  const url = `${base}${pathAndQuery.startsWith("/") ? pathAndQuery : `/${pathAndQuery}`}`;
  const cached = await readCache(url);
  if (cached && Date.now() - cached.savedAt < ttlMs) return { body: cached.body, stale: false };
  try {
    const body = await paced(async () => {
      const response = await fetch(url, { headers, cache: "no-store", signal: AbortSignal.timeout(12_000) });
      if (!response.ok) throw new CoinGeckoError(`CoinGecko returned ${response.status} for ${pathAndQuery}`, response.status);
      return (await response.json()) as unknown;
    });
    await writeCache(url, body);
    return { body, stale: false };
  } catch (error) {
    if (cached && Date.now() - cached.savedAt < STALE_MS) return { body: cached.body, stale: true };
    throw error;
  }
}
