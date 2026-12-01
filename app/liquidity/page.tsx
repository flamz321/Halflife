import { ReserveChart, RingStat, SurvivalChart } from "@/components/Charts";
import { ClockFace } from "@/components/ClockFace";
import { ReportMeta } from "@/components/ReportMeta";
import { formatDuration, formatPct, formatUsd } from "@/lib/format";
import { ALIVE_RESERVE_USD } from "@/lib/metrics";
import { getMarket } from "@/lib/market";

export const dynamic = "force-dynamic";
export const metadata = { title: "Half-life" };

export default async function LiquidityPage({ searchParams }: { searchParams: Promise<{ refresh?: string }> }) {
  const { refresh } = await searchParams;
  const report = await getMarket({ force: refresh === "1" });
  const tracked = report.pools.filter((pool) => pool.snapshotCount >= 4 && pool.liquidityHalfLifeSec != null);

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <p className="kicker">Half-life</p>
          <h1>How long the money stays.</h1>
          <p className="deck">
            A pool counts as alive with at least ${ALIVE_RESERVE_USD.toLocaleString("en-US")} still in it. Half-life is the age where half the pools are under that.
          </p>
        </div>
      </header>
      <ReportMeta report={report} />

      <section className="hero">
        <article className="card clock-card life">
          <ClockFace
            seconds={report.halfLifeSec}
            tone="life"
            since={report.fetchedAt}
            kicker="Half-life"
            caption={
              report.halfLifeSec == null
                ? "No age group with enough pools has dropped under half."
                : `From ${report.survivalPools} Solana pools. Trending lists are left out, because those are mostly pools that survived.`
            }
          />
        </article>
        <article className="card">
          <div className="card-head">
            <h2>Typical reserve by age</h2>
            <p>What a usual pool still holds.</p>
          </div>
          <ReserveChart buckets={report.buckets} />
        </article>
      </section>

      <section className="card section">
        <div className="card-head">
          <h2>Survival curve</h2>
          <p>Percent of pools in that age with more than $1,000 left.</p>
        </div>
        <SurvivalChart buckets={report.buckets} halfLifeSec={report.halfLifeSec} />
      </section>

      <section className="section launch-grid">
        {report.byLaunchpad.slice(0, 8).map((row) => (
          <RingStat
            key={row.id}
            label={row.name}
            rate={row.survival}
            value={formatDuration(row.halfLifeSec)}
            sub={`${row.alive}/${row.n} liquid · median ${formatUsd(row.medianReserve)}`}
          />
        ))}
      </section>

      <section className="card section">
        <div className="card-head">
            <h2 data-tip="Pools grouped by age. Share is how many in that group still have at least $1,000.">Age buckets</h2>
          <p>A pool is alive when it still has at least ${ALIVE_RESERVE_USD.toLocaleString("en-US")}.</p>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th data-tip="How old the pools in this row are.">Age</th>
                <th data-tip="How many pools fell in this age group.">Pools</th>
                <th data-tip="How many of them still have at least $1,000.">Liquid</th>
                <th data-tip="Liquid divided by pools in the row. Half-life is where this crosses 50 percent.">Share</th>
                <th data-tip="The middle reserve in the group, in dollars.">Median reserve</th>
              </tr>
            </thead>
            <tbody>
              {report.buckets.map((bucket) => (
                <tr key={bucket.label}>
                  <td>{bucket.label}</td>
                  <td className="num">{bucket.n}</td>
                  <td className="num">{bucket.alive}</td>
                  <td className="num">{bucket.rate == null ? "—" : formatPct(bucket.rate * 100)}</td>
                  <td className="num">{formatUsd(bucket.medianReserve)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card section">
        <div className="card-head">
          <h2 data-tip="A pool's own half-life, fit only after this server has saved its reserve several times and the reserve is falling.">Reserves this server has watched</h2>
          <p>A pool gets its own half-life after we have seen its reserve drop more than once.</p>
        </div>
        {tracked.length === 0 ? (
          <p className="empty">
            No pool has enough history yet. Each refresh saves the reserve CoinGecko reports. After a few saves, a falling pool gets its own half-life.
          </p>
        ) : (
          <div className="tape">
            {tracked.slice(0, 8).map((pool) => (
              <a key={pool.address} className="tape-row" href={`/pool/${pool.address}`}>
                <span className="mono">{formatDuration(pool.liquidityHalfLifeSec)}</span>
                <span>
                  <b>{pool.baseSymbol}</b> <span className="faint">{pool.snapshotCount} checks</span>
                </span>
                <span className="pill">{formatUsd(pool.reserveUsd)}</span>
              </a>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
