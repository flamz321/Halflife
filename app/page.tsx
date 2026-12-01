import Link from "next/link";
import { ClockFace } from "@/components/ClockFace";
import { CopyBoard, widestGap, gapSentence } from "@/components/CopyBoard";
import { ReserveChart, RingStat, SurvivalChart } from "@/components/Charts";
import { PoolTable } from "@/components/PoolTable";
import { ReportMeta } from "@/components/ReportMeta";
import { formatDuration, formatPct, formatUsd } from "@/lib/format";
import { getMarket } from "@/lib/market";
import { loadCopyBoard } from "@/lib/rwa";

export const dynamic = "force-dynamic";

export default async function HomePage({ searchParams }: { searchParams: Promise<{ refresh?: string }> }) {
  const { refresh } = await searchParams;
  const report = await getMarket({ force: refresh === "1" });
  const copies = await loadCopyBoard().catch(() => []);
  const exitSeconds = report.marketExit.kmMedianExitSec ?? report.marketExit.medianExitSec;
  const exitOpen = report.marketExit.kmMedianExitSec == null;
  const ranked = report.byLaunchpad.filter((row) => row.n >= 8).slice(0, 8);

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <p className="kicker">Overview</p>
          <h1>
            How long pools last, and <span className="accent">how fast people sell.</span>
          </h1>
          <p className="deck">
            Every Solana pool this pull returned. One clock is the age when half of them fall under $1,000. The other is how fast buyers sell.
          </p>
        </div>
        <Link className="btn" href="/method" data-tip="The rules behind both clocks: what counts as alive, what is left out, and why a number can be blank.">
          How we calculate this
        </Link>
      </header>
      <section className="card track-card">
        <p className="kicker" data-tip="One project enters one track. This one is Analytics, Data and Media, because the product is something you read.">
          Track
        </p>
        <h2>Analytics, Data &amp; Media</h2>
        <p>
          You read a result here. The clocks, the copy gap, and each pool page turn CoinGecko&apos;s Solana data into a number you can say out loud. Nothing on this site places a trade.
        </p>
        <ul className="track-list">
          <li data-tip="The age when half the pools in this pull are under $1,000.">
            <b>Liquidity half-life</b>
            <span>How old pools are when half of them no longer have $1,000 left.</span>
          </li>
          <li data-tip="Time from a buy to the first sell. Holders stay in the count.">
            <b>Exit clock</b>
            <span>How long buyers wait before they sell, with people still holding counted.</span>
          </li>
          <li data-tip="Same stock or commodity, more than one token. The percent is the price gap.">
            <b>Copy gap</b>
            <span>How far apart the tokens for one stock, ETF, or commodity sit.</span>
          </li>
          <li data-tip="Search any Solana mint. The page shows reserve, volume, sells, GT score, and holders.">
            <b>Any pool</b>
            <span>Search a token. Read its reserve, volume, sells, GT score, and holders.</span>
          </li>
        </ul>
      </section>
      <ReportMeta report={report} />
      {report.notes.length > 0 && (
        <ul className="notes">
          {report.notes.map((note) => (
            <li key={note}>{note}</li>
          ))}
        </ul>
      )}

      <section className="hero">
        <article className="card clock-card life">
          <ClockFace
            seconds={report.halfLifeSec}
            tone="life"
            since={report.fetchedAt}
            kicker="Liquidity half-life"
            caption={
              report.halfLifeSec == null
                ? "Most pools in this pull still have at least $1,000. No half-life yet."
                : "Half the pools here are under $1,000 by this age."
            }
          />
          <div className="stat-row">
            <div data-tip="How many Solana pools are in this pull. The half-life uses all of them.">
              <span>Pools</span>
              <strong>{report.survivalPools.toLocaleString("en-US")}</strong>
            </div>
            <div data-tip="Share of this pull that still has at least $1,000 in the pool.">
              <span>Still liquid</span>
              <strong>
                {formatPct((report.pools.filter((pool) => pool.survival && pool.alive).length / Math.max(1, report.survivalPools)) * 100)}
              </strong>
            </div>
            <div data-tip="A pool under $1,000 is treated as spent. Half-life is the age where half this pull is under this.">
              <span>Threshold</span>
              <strong>$1,000</strong>
            </div>
          </div>
        </article>
        <article className="card clock-card exit">
          <ClockFace
            seconds={exitSeconds}
            tone="exit"
            since={report.fetchedAt}
            kicker={exitOpen ? "People who already sold" : "Half of buyers have sold"}
            caption={
              report.marketExit.pools === 0
                ? "No trades loaded yet. Use the sell column in the table until they do."
                : exitOpen
                  ? `${report.marketExit.stillIn} of ${report.marketExit.buyers} buyers are still in. This time is only for the ones who sold.`
                  : `Half of ${report.marketExit.buyers} buyers had sold by this time. People still holding are included.`
            }
          />
          <div className="stat-row">
            <div data-tip="Wallets that bought in the trades we loaded.">
              <span>Buyers</span>
              <strong>{report.marketExit.buyers}</strong>
            </div>
            <div data-tip="Buyers who later sold. The clock also counts people who have not sold.">
              <span>Sold</span>
              <strong>{report.marketExit.exited}</strong>
            </div>
            <div data-tip="Buyers with no sell after their buy. They keep the clock from only measuring the fastest exits.">
              <span>Still in</span>
              <strong>{report.marketExit.stillIn}</strong>
            </div>
          </div>
        </article>
      </section>

      <section className="grid-2">
        <article className="card">
          <div className="card-head">
            <h2 data-tip="Share of pools in each age group that still have at least $1,000. The dashed line is 50 percent.">
              Pools still funded
            </h2>
            <p>Percent with at least $1,000 left. The dashed line is half.</p>
          </div>
          <SurvivalChart buckets={report.buckets} halfLifeSec={report.halfLifeSec} />
        </article>
        <article className="card">
          <div className="card-head">
            <h2 data-tip="The middle reserve in each age group. One huge pool does not set the bar.">
              Typical reserve
            </h2>
            <p>Usual dollars left in the pool, by age.</p>
          </div>
          <ReserveChart buckets={report.buckets} />
        </article>
      </section>

      <section className="section launch-grid">
        {ranked.map((row) => (
          <RingStat
            key={row.id}
            label={row.name}
            rate={row.survival}
            value={formatDuration(row.halfLifeSec)}
            sub={`${row.n} pools · still funded`}
          />
        ))}
      </section>

      <section className="section">
        <div className="card-head">
            <h2 data-tip="Solana pools CoinGecko marks as trending right now. They are also in the half-life, along with every other pool in this pull.">
              Moving now
            </h2>
          <p>Trending Solana pools. They are in the half-life too. Open one for its trades.</p>
        </div>
        <div className="move-row">
          {report.trending.map((pool) => (
            <a
              key={pool.address}
              className="card move-card"
              href={`/pool/${pool.address}`}
              data-tip={`${pool.baseSymbol} on ${pool.launchpad}. Reserve is dollars still in the pool. Opens the pool page. Not used in the half-life.`}
            >
              <span>
                <b>{pool.baseSymbol}</b>
                <small>
                  {pool.launchpad} · {pool.quoteSymbol}
                </small>
              </span>
              <strong>{formatUsd(pool.reserveUsd)}</strong>
            </a>
          ))}
        </div>
        {!report.trending.length && <p className="empty">Trending pools did not load.</p>}
      </section>

      <section className="section card">
        <div className="card-head">
          <h2 data-tip="The same stock, ETF, or commodity can exist as several tokens, each from a different issuer. The percent is how far the dearest copy sits above the cheapest. It is not used in the pool clocks.">
            Same name, more than one token
          </h2>
          <p>
            <Link className="inline" href="/assets" data-tip="The full tokenized list, with logos, and every copy of a name.">
              Open the list
            </Link>
          </p>
        </div>
        {widestGap(copies) && <p className="note">{gapSentence(widestGap(copies)!)}</p>}
        <CopyBoard assets={copies} />
      </section>

      <section className="section">
        <PoolTable pools={report.pools} initialNow={report.fetchedAt} halfLifeSec={report.halfLifeSec} />
      </section>
    </div>
  );
}
