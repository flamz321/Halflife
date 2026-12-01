import Link from "next/link";
import { formatWhen } from "@/lib/format";
import type { MarketReport } from "@/lib/types";

export function ReportMeta({ report, refreshHref = "?refresh=1" }: { report: MarketReport; refreshHref?: string }) {
  return (
    <div className="meta-row">
      <span data-tip={report.stale ? "CoinGecko rate-limited this run. These numbers are the last good response, not a fresh pull." : "These numbers were just fetched from CoinGecko for Solana."}>
        <i className={report.stale ? "dot warn" : "dot"} /> {report.stale ? "Cached snapshot" : "Live"} · Solana
      </span>
      <span data-tip="Which CoinGecko host answered. Public onchain API, or the Analyst API if a key is set.">{report.source}</span>
      <span data-tip="Every pool in this pull. The half-life is calculated on all of them.">{report.survivalPools.toLocaleString("en-US")} pools in this pull</span>
      <span data-tip="When this pull was fetched, in UTC.">Updated {formatWhen(report.fetchedAt)}</span>
      <Link href={refreshHref} data-tip="Ask CoinGecko again and rebuild both clocks. Can take half a minute if the cache is cold.">
        Refresh
      </Link>
      <span>
        <a className="inline" href="https://www.coingecko.com/en/api" target="_blank" rel="noreferrer" data-tip="Credit for the data. Required by the hackathon.">
          Data by Coingecko API
        </a>
      </span>
    </div>
  );
}
