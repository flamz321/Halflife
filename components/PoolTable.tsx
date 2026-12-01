"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { LiveAge } from "@/components/LiveAge";
import { formatDuration, formatPct, formatUsd } from "@/lib/format";
import type { Pool } from "@/lib/types";

type SortKey = "volume" | "age" | "reserve" | "change" | "pressure" | "priceHalf";

const PAGE_SIZE = 18;

const SORTS: { key: SortKey; label: string; tip: string }[] = [
  { key: "volume", label: "Volume", tip: "Sort by dollars traded in the last 24 hours." },
  { key: "age", label: "Age", tip: "Sort by how old the pool is." },
  { key: "reserve", label: "Reserve", tip: "Sort by dollars still in the pool." },
  { key: "change", label: "24h", tip: "Sort by the price change over the last 24 hours." },
  { key: "pressure", label: "Sells, 1h", tip: "Sort by the share of last-hour trades that were sells." },
  { key: "priceHalf", label: "Price halved", tip: "Sort by how fast the price fell by half. Pools that have not halved sort separately." },
];

export function PoolTable({
  pools,
  initialNow,
  halfLifeSec,
  defaultSort = "volume",
}: {
  pools: Pool[];
  initialNow: string;
  halfLifeSec: number | null;
  defaultSort?: SortKey;
}) {
  const [sort, setSort] = useState<SortKey>(defaultSort);
  const [dir, setDir] = useState<1 | -1>(defaultSort === "age" || defaultSort === "priceHalf" ? 1 : -1);
  const [query, setQuery] = useState("");
  const [pad, setPad] = useState("all");
  const [page, setPage] = useState(0);
  const [remote, setRemote] = useState<Pool[]>([]);
  const [looking, setLooking] = useState(false);

  const pads = useMemo(() => {
    const names = [...new Set(pools.map((pool) => pool.launchpad))].sort();
    return names;
  }, [pools]);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) {
      setRemote([]);
      setLooking(false);
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => {
      setLooking(true);
      fetch(`/api/search?q=${encodeURIComponent(q)}`, { signal: controller.signal })
        .then((response) => response.json())
        .then((body: { pools?: Pool[] }) => setRemote(body.pools ?? []))
        .catch((error: { name?: string }) => {
          if (error?.name !== "AbortError") setRemote([]);
        })
        .finally(() => setLooking(false));
    }, 400);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  function toggle(next: SortKey) {
    if (next === sort) setDir((current) => (current === 1 ? -1 : 1));
    else {
      setSort(next);
      setDir(next === "age" || next === "priceHalf" ? 1 : -1);
    }
    setPage(0);
  }

  const rows = useMemo(() => {
    const byAddress = new Map(pools.map((pool) => [pool.address, pool]));
    for (const pool of remote) {
      if (!byAddress.has(pool.address)) byAddress.set(pool.address, pool);
    }
    const q = query.trim().toLowerCase();
    const filtered = [...byAddress.values()].filter((pool) => {
      if (pad !== "all" && pool.launchpad !== pad) return false;
      if (!q) return true;
      const label = [pool.baseSymbol, pool.quoteSymbol, pool.name, pool.launchpad].join(" ").toLowerCase();
      if (label.includes(q)) return true;
      // Short words show up inside mints (the "bonk" suffix). Only match an address when the query is long enough to be one.
      if (q.length < 8) return false;
      return pool.address.toLowerCase().includes(q) || pool.baseAddress.toLowerCase().includes(q);
    });
    const value = (pool: Pool) => {
      if (sort === "volume") return pool.volume.h24 ?? -1;
      if (sort === "reserve") return pool.reserveUsd;
      if (sort === "change") return pool.priceChange.h24 ?? -10_000;
      if (sort === "pressure") return pool.sellPressureH1 ?? -1;
      if (sort === "priceHalf") return pool.priceHalfLifeSec ?? Number.POSITIVE_INFINITY;
      return pool.ageSec;
    };
    return filtered.sort((a, b) => (value(a) - value(b)) * dir);
  }, [pools, remote, query, pad, sort, dir]);

  const pageCount = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const safePage = Math.min(page, pageCount - 1);
  const start = safePage * PAGE_SIZE;
  const visible = rows.slice(start, start + PAGE_SIZE);
  const from = rows.length === 0 ? 0 : start + 1;
  const to = start + visible.length;

  return (
    <div>
      <div className="card-head pool-head">
        <div>
          <h2 data-tip="Every Solana pool in this pull, plus anything CoinGecko returns when you search. Open a card for trades, candles, GT score, and holders.">
            Pools
          </h2>
          <p>
            {looking
              ? "Asking CoinGecko…"
              : rows.length === 0
                ? "No pools match that."
                : `Showing ${from}–${to} of ${rows.length.toLocaleString("en-US")}.`}
          </p>
        </div>
        <div className="pool-tools">
          <input
            className="pool-search"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setPage(0);
            }}
            placeholder="Any token, mint, or pool"
            aria-label="Search pools"
            data-tip="Filters this pull, and also asks CoinGecko. A mint or a name that is not on this page can still open."
          />
          <div className="sorts" role="group" aria-label="Venue">
            <button
              type="button"
              className={pad === "all" ? "sort-chip on" : "sort-chip"}
              aria-pressed={pad === "all"}
              data-tip="Every venue in this pull."
              onClick={() => {
                setPad("all");
                setPage(0);
              }}
            >
              All venues
            </button>
            {pads.map((name) => (
              <button
                key={name}
                type="button"
                className={pad === name ? "sort-chip on" : "sort-chip"}
                aria-pressed={pad === name}
                data-tip={`Only ${name} pools.`}
                onClick={() => {
                  setPad(name);
                  setPage(0);
                }}
              >
                {name}
              </button>
            ))}
          </div>
          <div className="sorts" role="group" aria-label="Sort pools">
            {SORTS.map((item) => (
              <button
                key={item.key}
                type="button"
                className={sort === item.key ? "sort-chip on" : "sort-chip"}
                onClick={() => toggle(item.key)}
                aria-pressed={sort === item.key}
                data-tip={item.tip}
              >
                {item.label}
                {sort === item.key ? (dir === 1 ? " ↑" : " ↓") : ""}
              </button>
            ))}
          </div>
        </div>
      </div>

      {visible.length === 0 ? (
        <p className="empty">{looking ? "Looking that up on CoinGecko." : "Try a token name, a mint, or part of a pool address."}</p>
      ) : (
        <div className="pool-grid">
          {visible.map((pool) => {
            const life = halfLifeSec && halfLifeSec > 0 ? Math.min(1, pool.ageSec / halfLifeSec) : 0;
            const change = pool.priceChange.h24;
            return (
              <Link
                key={pool.address}
                href={`/pool/${pool.address}`}
                className="card pool-card"
                data-tip={`${pool.baseSymbol} on ${pool.launchpad}. Opens trades, candles, price, GT score, and holders.`}
              >
                <div className="pool-top">
                  <span className="token">
                    {pool.image ? (
                      // Token logos are remote and sit beside the symbol.
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={pool.image} alt="" />
                    ) : (
                      <span className="avatar">{pool.baseSymbol.slice(0, 1)}</span>
                    )}
                    <span>
                      <b>{pool.baseSymbol}</b>
                      <small>
                        {pool.quoteSymbol} · {pool.name}
                      </small>
                    </span>
                  </span>
                  <span
                    className={pool.alive ? "pill alive" : "pill thin"}
                    data-tip={pool.alive ? "At least $1,000 is still in the pool." : "Under $1,000 left. Counted as spent for the half-life."}
                  >
                    {pool.alive ? "Liquid" : "Thin"}
                  </span>
                </div>
                <p className="pool-launch" data-tip="The venue CoinGecko filed this pool under.">
                  {pool.launchpad}
                </p>
                <div className="pool-meta">
                  <div data-tip="Dollars traded in this pool over the last 24 hours.">
                    <span>Volume, 24h</span>
                    <strong>{formatUsd(pool.volume.h24)}</strong>
                  </div>
                  <div data-tip="Price change over the last 24 hours.">
                    <span>24h</span>
                    <strong className={change == null ? undefined : change < 0 ? "down" : "up"}>
                      {change == null ? "—" : `${change >= 0 ? "+" : ""}${formatPct(change, 1)}`}
                    </strong>
                  </div>
                  <div data-tip="Time since the pool was created. The bar compares that age with the half-life of this pull.">
                    <span>Age</span>
                    <strong>
                      <LiveAge createdAt={pool.createdAt} initialNow={initialNow} />
                    </strong>
                    {halfLifeSec != null && (
                      <div className="bar wide">
                        <i style={{ width: `${life * 100}%` }} />
                      </div>
                    )}
                  </div>
                  <div data-tip="Dollars CoinGecko reports still in the pool.">
                    <span>Reserve</span>
                    <strong>{formatUsd(pool.reserveUsd)}</strong>
                  </div>
                  <div data-tip="How long the price took to fall by half. Blank if it has not, inside 24 hours.">
                    <span>Price halved</span>
                    <strong>{formatDuration(pool.priceHalfLifeSec)}</strong>
                  </div>
                  <div data-tip="Sells divided by buys plus sells over the last hour. A share, not a clock time.">
                    <span>Sells, 1h</span>
                    <strong>{pool.sellPressureH1 == null ? "—" : formatPct(pool.sellPressureH1 * 100)}</strong>
                    <div className="bar wide exit">
                      <i style={{ width: `${(pool.sellPressureH1 ?? 0) * 100}%` }} />
                    </div>
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      )}

      <div className="pager">
        <p className="note">Search asks CoinGecko for any Solana token, not only the pools already on this page. Thin means the reserve is under $1,000.</p>
        <div className="pager-pages">
          <button type="button" data-tip="Previous 18 pools." onClick={() => setPage(safePage - 1)} disabled={safePage === 0}>
            Previous
          </button>
          <span className="chip" data-tip="Which page of this list you are on.">
            Page {safePage + 1} of {pageCount}
          </span>
          <button type="button" data-tip="Next 18 pools." onClick={() => setPage(safePage + 1)} disabled={safePage >= pageCount - 1}>
            Next
          </button>
        </div>
      </div>
    </div>
  );
}
