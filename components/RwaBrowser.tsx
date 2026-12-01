"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { Mark } from "@/components/Mark";
import { formatPct, formatUsd } from "@/lib/format";
import type { RwaAsset, RwaQuote } from "@/lib/types";

const PAGE_SIZE = 18;

const FILTERS = [
  { id: "all", label: "All" },
  { id: "stock", label: "Stocks" },
  { id: "etf", label: "ETFs" },
  { id: "commodity", label: "Commodities" },
] as const;

const TYPE_LABEL: Record<string, string> = {
  stock: "Stock",
  etf: "ETF",
  commodity: "Commodity",
};

type Kind = (typeof FILTERS)[number]["id"];

export function RwaBrowser({ assets }: { assets: RwaAsset[] }) {
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState<Kind>("all");
  const [page, setPage] = useState(0);
  const [quotes, setQuotes] = useState<Record<string, RwaQuote>>({});

  const counts = useMemo(() => {
    return {
      all: assets.length,
      stock: assets.filter((asset) => asset.assetType === "stock").length,
      etf: assets.filter((asset) => asset.assetType === "etf").length,
      commodity: assets.filter((asset) => asset.assetType === "commodity").length,
    };
  }, [assets]);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return assets.filter((asset) => {
      if (kind !== "all" && asset.assetType !== kind) return false;
      if (!q) return true;
      return `${asset.symbol} ${asset.name} ${asset.id}`.toLowerCase().includes(q);
    });
  }, [assets, query, kind]);

  const pageCount = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const safePage = Math.min(page, pageCount - 1);
  const visible = rows.slice(safePage * PAGE_SIZE, safePage * PAGE_SIZE + PAGE_SIZE);
  const from = rows.length === 0 ? 0 : safePage * PAGE_SIZE + 1;
  const to = safePage * PAGE_SIZE + visible.length;
  const visibleKey = visible.map((asset) => asset.id).join(",");

  const tried = useRef(new Set<string>());

  useEffect(() => {
    const ids = visibleKey.split(",").filter(Boolean);
    const missing = ids.filter((id) => !tried.current.has(id));
    if (!missing.length) return;
    for (const id of missing) tried.current.add(id);
    const controller = new AbortController();
    fetch(`/api/rwa/quotes?ids=${encodeURIComponent(missing.join(","))}`, { signal: controller.signal })
      .then((response) => response.json())
      .then((body: { quotes?: RwaQuote[] }) => {
        const next: Record<string, RwaQuote> = {};
        for (const quote of body.quotes || []) next[quote.id] = quote;
        if (Object.keys(next).length) setQuotes((current) => ({ ...current, ...next }));
      })
      .catch((error: { name?: string }) => {
        if (error?.name === "AbortError") {
          for (const id of missing) tried.current.delete(id);
        }
      });
    return () => controller.abort();
  }, [visibleKey]);

  return (
    <div className="rwa-browser">
      <div className="rwa-tools">
        <input
          className="pool-search"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setPage(0);
          }}
          placeholder="Search a company, ticker, or commodity"
          aria-label="Search tokenized assets"
          data-tip="Looks through CoinGecko's tokenized-asset list by ticker or name. Opens that name's copies. This is not the Solana pool search."
        />
        <div className="sorts" role="group" aria-label="Asset type">
          {FILTERS.map((filter) => (
            <button
              key={filter.id}
              type="button"
              className={kind === filter.id ? "sort-chip on" : "sort-chip"}
              aria-pressed={kind === filter.id}
              data-tip={
                filter.id === "all"
                  ? "Every tokenized name CoinGecko returned: stocks, ETFs, and commodities."
                  : `Only the ${filter.label.toLowerCase()} on the list.`
              }
              onClick={() => {
                setKind(filter.id);
                setPage(0);
              }}
            >
              {filter.label} {counts[filter.id].toLocaleString("en-US")}
            </button>
          ))}
        </div>
      </div>

      <p className="note" style={{ marginTop: 0, marginBottom: 12 }}>
        {rows.length === 0
          ? "Nothing on the list matches that."
          : `Showing ${from}–${to} of ${rows.length.toLocaleString("en-US")}.`}
      </p>

      {visible.length === 0 ? (
        <p className="empty">Try a ticker like TSLA, or a name like gold.</p>
      ) : (
        <div className="rwa-grid">
          {visible.map((asset) => {
            const kindLabel = TYPE_LABEL[asset.assetType] || asset.assetType;
            const quote = quotes[asset.id];
            const change = quote?.change24h;
            return (
              <Link
                key={asset.id}
                className="card rwa-card"
                href={`/assets/${asset.id}`}
                data-tip={`${asset.name} (${asset.symbol}). Opens the tokens that track it and how far their prices sit apart.`}
              >
                <Mark src={quote?.image} letter={asset.symbol || asset.name} />
                <span className="rwa-sym">
                  <b>{asset.symbol}</b>
                  <span className="tag">{kindLabel}</span>
                </span>
                <span className="rwa-name">{asset.name}</span>
                <span className="rwa-meta">
                  <span className="num">{quote?.price != null ? formatUsd(quote.price) : ""}</span>
                  {change != null && (
                    <span className={change >= 0 ? "up" : "down"}>
                      {change >= 0 ? "+" : ""}
                      {formatPct(change, 1)} 24h
                    </span>
                  )}
                </span>
              </Link>
            );
          })}
        </div>
      )}

      <div className="pager">
        <p className="note">Each card opens that name. The logo and price come from CoinGecko when the name has an onchain market.</p>
        <div className="pager-pages">
          <button type="button" data-tip="Previous page of this list." onClick={() => setPage(safePage - 1)} disabled={safePage === 0}>
            Previous
          </button>
          <span className="chip" data-tip="Which page of the filtered list you are on.">
            Page {safePage + 1} of {pageCount}
          </span>
          <button
            type="button"
            data-tip="Next page of this list."
            onClick={() => setPage(safePage + 1)}
            disabled={safePage >= pageCount - 1}
          >
            Next
          </button>
        </div>
      </div>
    </div>
  );
}
