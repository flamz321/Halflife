import Link from "next/link";
import { Histogram } from "@/components/Charts";
import { ClockFace } from "@/components/ClockFace";
import { PoolTable } from "@/components/PoolTable";
import { ReportMeta } from "@/components/ReportMeta";
import { formatDuration, formatPct, formatUsd, shortAddr } from "@/lib/format";
import { getMarket } from "@/lib/market";

export const dynamic = "force-dynamic";
export const metadata = { title: "Exit clock" };

export default async function ClockPage({ searchParams }: { searchParams: Promise<{ refresh?: string }> }) {
  const { refresh } = await searchParams;
  const report = await getMarket({ force: refresh === "1" });
  const exit = report.marketExit;
  const open = exit.kmMedianExitSec == null;
  const seconds = exit.kmMedianExitSec ?? exit.medianExitSec;

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <p className="kicker">Exit clock</p>
          <h1>How fast people sell.</h1>
          <p className="deck">
            Each buyer is timed from their first buy to their first sell. People who have not sold yet still count, so the fastest sellers do not stand in for everyone.
          </p>
        </div>
      </header>
      <ReportMeta report={report} />

      <section className="hero">
        <article className="card clock-card exit">
          <ClockFace
            seconds={seconds}
            tone="exit"
            since={report.fetchedAt}
            kicker={open ? "People who sold" : "Half of buyers have sold"}
            caption={
              exit.pools
                ? open
                  ? `More than half of ${exit.buyers} buyers are still in. This is the middle time among the ${exit.exited} who sold.`
                  : `From ${exit.pools} ${exit.pools === 1 ? "pool" : "pools"} and ${exit.buyers} wallets in the latest trades.`
                : "CoinGecko did not return trades this time."
            }
          />
        </article>
        <article className="card">
          <div className="card-head">
            <h2 data-tip="How the completed sells are spread out. People still holding are not in these bars.">How long until the sell</h2>
            <p>Only people who already sold.</p>
          </div>
          <Histogram bins={exit.bins} />
          <div className="stat-row">
            <div data-tip="Buyers in these trades who already sold.">
              <span>Sold</span>
              <strong>{exit.exited}</strong>
            </div>
            <div data-tip="Buyers who have not sold yet. They are in the clock, not in the bars.">
              <span>Holding</span>
              <strong>{exit.stillIn}</strong>
            </div>
            <div data-tip="Sold divided by everyone who bought.">
              <span>Share sold</span>
              <strong>{exit.buyers ? formatPct((exit.exited / exit.buyers) * 100) : "—"}</strong>
            </div>
          </div>
        </article>
      </section>

      <section className="grid-2 section">
        <article className="card">
          <div className="card-head">
            <h2 data-tip="The shortest buy-to-sell times in the trades we loaded. Fast exits, not the typical buyer.">Fastest sells</h2>
            <p>Shortest time from buy to sell.</p>
          </div>
          <div className="tape">
            {exit.fastest.length === 0 && <p className="empty">Nobody in these trades both bought and sold.</p>}
            {exit.fastest.map((row, index) => (
              <Link key={`${row.wallet}-${row.poolAddress}-${index}`} href={`/pool/${row.poolAddress}`} className="tape-row">
                <span className="mono">{formatDuration(row.exitSec)}</span>
                <span>
                  <b>{row.baseSymbol}</b> <span className="faint">{shortAddr(row.wallet)}</span>
                </span>
                <span className="pill sell">{formatUsd(row.volumeUsd)}</span>
              </Link>
            ))}
          </div>
        </article>
        <article className="card">
          <div className="card-head">
            <h2 data-tip="The pools whose trades were used for the clock. Picked because people were selling.">These pools</h2>
            <p>Picked because people were selling.</p>
          </div>
          <div className="tape">
            {report.tapes.map((tape) => (
              <Link key={tape.poolAddress} href={`/pool/${tape.poolAddress}`} className="tape-row">
                <span className="mono">{formatDuration(tape.kmMedianExitSec ?? tape.medianExitSec)}</span>
                <span>
                  <b>{tape.baseSymbol}</b>
                  <span className="faint">
                    {" "}
                    {tape.exited} sold · {tape.stillIn} holding
                  </span>
                </span>
                <span className="pill">{formatUsd(tape.netExitUsdPerMin)}/min</span>
              </Link>
            ))}
            {!report.tapes.length && <p className="empty">Trades did not load. The cards below still show the share of sells in the last hour.</p>}
          </div>
          <p className="note">The dollar figure is sells minus buys over the trades we saw. It describes that window. It does not say what happens next.</p>
        </article>
      </section>

      <section className="section">
        <PoolTable pools={report.pools} initialNow={report.fetchedAt} halfLifeSec={report.halfLifeSec} defaultSort="pressure" />
      </section>
    </div>
  );
}
