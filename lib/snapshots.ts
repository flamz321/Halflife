import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { reserveHalfLifeSec } from "./metrics";

const FILE = path.join(process.cwd(), ".data", "snapshots.json");
const MAX_POINTS = 64;
const MIN_GAP_MS = 30_000;

export type Snapshot = { t: number; reserve: number; price: number | null };

type Store = Record<string, Snapshot[]>;

async function readStore(): Promise<Store> {
  try {
    const raw = await readFile(FILE, "utf8");
    const parsed = JSON.parse(raw) as Store;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

async function writeStore(store: Store) {
  await mkdir(path.dirname(FILE), { recursive: true });
  const tmp = `${FILE}.${process.pid}.${Date.now()}.tmp`;
  await writeFile(tmp, JSON.stringify(store));
  await rename(tmp, FILE);
}

export async function recordSnapshots(
  rows: { address: string; reserveUsd: number; priceUsd: number | null }[],
  now = Date.now(),
): Promise<Store> {
  const store = await readStore();
  for (const row of rows) {
    if (!row.address || !Number.isFinite(row.reserveUsd)) continue;
    const list = store[row.address] ?? [];
    const last = list[list.length - 1];
    if (last && now - last.t < MIN_GAP_MS && Math.abs(last.reserve - row.reserveUsd) < 0.5) continue;
    list.push({ t: now, reserve: row.reserveUsd, price: row.priceUsd });
    store[row.address] = list.slice(-MAX_POINTS);
  }
  await writeStore(store);
  return store;
}

export async function snapshotsFor(address: string): Promise<Snapshot[]> {
  const store = await readStore();
  return store[address] ?? [];
}

export function halfLifeFromStore(store: Store, address: string): { sec: number | null; count: number } {
  const snaps = store[address] ?? [];
  return { sec: reserveHalfLifeSec(snaps), count: snaps.length };
}
