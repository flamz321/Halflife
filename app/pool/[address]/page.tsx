import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CandleChart } from "@/components/Charts";
import { ClockFace } from "@/components/ClockFace";
import { LiveAge } from "@/components/LiveAge";
import { formatDuration, formatPct, formatUsd, formatWhen, geckoTerminalPool, shortAddr, solscanAccount, solscanToken } from "@/lib/format";
import { getPoolDetail } from "@/lib/pool";
import { isSolanaAddress } from "@/lib/solana";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ address: string }> }): Promise<Metadata> {
  const { address } = await params;
  return { title: address.slice(0, 6) };
}

export default async function PoolPage({ params }: { params: Promise<{ address: string }> }) {
  const { address } = await params;
  if (!isSolanaAddress(address)) notFound();
  const detail = await getPoolDetail(address);
  if (!detail) notFound();
  const { pool, tape } = detail;
  const exitSeconds = tape?.kmMedianExitSec ?? tape?.medianExitSec ?? null;
  const exitOpen = tape != null && tape.kmMedianExitSec == null && tape.medianExitSec != null;
  const nowIso = new Date().toISOString();

  return (
    <div className="page">
      <Link href="/" className="back">
        ← All pools
      </Link>
      <header className="page-head" style={{ marginTop: 12 }}>
        <div className="token-hero">
          {pool.image ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={pool.image} alt="" />
          ) : (
            <span className="avatar">{pool.baseSymbol.slice(0, 1)}</span>
          )}
          <div>
            <p className="kicker">{pool.launchpad}</p>
            <h1>
              {pool.baseSymbol}
              <span style={{ color: "var(--faint)", fontWeight: 480 }}> / {pool.quoteSymbol}</span>
            </h1>
            <p className="deck">
              <LiveAge createdAt={pool.createdAt} initialNow={nowIso} /> old · {formatUsd(pool.reserveUsd)} reserve ·{" "}
              {pool.alive ? "still liquid" : "under $1,000"}
            </p>
            {detail.facts && (
              <div className="chip-row" style={{ marginTop: 10 }}>
                {detail.facts.priceUsd != null && (
                  <span className="chip" data-tip="Live token price from CoinGecko, plus the change over 24 hours.">
                    {formatUsd(detail.facts.priceUsd)}
                    {detail.facts.change24h != null
                      ? ` · ${detail.facts.change24h >= 0 ? "+" : ""}${detail.facts.change24h.toFixed(1)}% 24h`
                      : ""}
                  </span>
                )}
                {detail.facts.gtScore != null && <span className="chip" data-tip="CoinGecko's GT score for this token. Higher means more of their safety checks passed.">GT {Math.round(detail.facts.gtScore)}</span>}
                {detail.facts.holders != null && (
                  <span className="chip" data-tip="How many wallets hold this token, from CoinGecko.">{detail.facts.holders.toLocaleString("en-US")} holders</span>
                )}
                {detail.facts.mintRevoked != null && (
                  <span className="chip" data-tip="Whether anyone can still mint more of this token. Turned off means that authority is gone.">{detail.facts.mintRevoked ? "Mint turned off" : "Mint still on"}</span>
                )}
                {detail.facts.freezeRevoked != null && (
                  <span className="chip" data-tip="Whether the token can still be frozen. Turned off means that authority is gone.">{detail.facts.freezeRevoked ? "Freeze turned off" : "Freeze still on"}</span>
                )}
              </div>
            )}
          </div>
        </div>
        <div className="links">
          <a className="btn ghost" href={solscanAccount(pool.address)} target="_blank" rel="noreferrer" data-tip="The pool account on Solscan, Solana's block explorer.">
            Pool on Solscan
          </a>
          {pool.baseAddress && (
            <a className="btn ghost" href={solscanToken(pool.baseAddress)} target="_blank" rel="noreferrer" data-tip="The token mint on Solscan.">
              Token
            </a>
          )}
          <a className="btn ghost" href={geckoTerminalPool(pool.address)} target="_blank" rel="noreferrer" data-tip="This pool's chart on CoinGecko's onchain site.">
            CoinGecko chart
          </a>
        </div>
      </header>

      <section className="hero">
        <article className="card clock-card exit">
          <ClockFace
            seconds={exitSeconds}
            tone="exit"
            kicker={exitOpen ? "People who sold" : "Time to sell"}
            caption={
              tape
                ? `${tape.trades} trades. ${tape.buyers} buyers. ${tape.exited} sold. ${tape.stillIn} still holding.`
                : "CoinGecko did not return trades for this pool."
            }
          />
          {tape && (
            <div className="stat-row">
              <div data-tip="Dollars bought in the trades loaded for this pool.">
                <span>Buy flow</span>
                <strong>{formatUsd(tape.buyUsd)}</strong>
              </div>
              <div data-tip="Dollars sold in those same trades.">
                <span>Sell flow</span>
                <strong>{formatUsd(tape.sellUsd)}</strong>
              </div>
              <div data-tip="Sell dollars minus buy dollars, per minute of the trades we saw. It describes that window only.">
                <span>Net / min</span>
                <strong>{formatUsd(tape.netExitUsdPerMin)}</strong>
              </div>
            </div>
          )}
        </article>
        <article className="card clock-card life">
          <ClockFace
            seconds={detail.priceHalfLifeFromHighSec ?? pool.priceHalfLifeSec}
            tone="life"
            kicker={detail.priceHalfLifeFromHighSec != null ? "Price fell by half" : "Price change"}
            caption={
              detail.priceHalfLifeFromHighSec != null
                ? `Time from the high to the first ${detail.candleTimeframe} close at half that price or lower.`
                : detail.drawdownFromHigh != null
                  ? `Price is ${formatPct(Math.abs(detail.drawdownFromHigh) * 100)} ${detail.drawdownFromHigh < 0 ? "under" : "over"} its high here, and has not fallen by half.`
                  : "Not enough price history yet to time a drop from the high."
            }
          />
          <div className="stat-row">
            <div data-tip="This pool's own reserve half-life. Shown only after the server has watched the reserve fall. Otherwise there is not enough history.">
              <span>Reserve history</span>
              <strong>{pool.liquidityHalfLifeSec != null ? formatDuration(pool.liquidityHalfLifeSec) : "not enough yet"}</strong>
            </div>
            <div data-tip="Share of this pool's last-hour trades that were sells.">
              <span>1h sells</span>
              <strong>{pool.sellPressureH1 == null ? "—" : formatPct(pool.sellPressureH1 * 100)}</strong>
            </div>
            <div data-tip="Fully diluted value CoinGecko reports for the token.">
              <span>FDV</span>
              <strong>{formatUsd(pool.fdvUsd)}</strong>
            </div>
          </div>
        </article>
      </section>

      <section className="card section">
        <div className="card-head">
          <h2 data-tip="CoinGecko price candles for this token in dollars. Bars along the bottom are volume.">
            {detail.candles.length < 2
              ? "Price history"
              : detail.candleTimeframe === "minute"
                ? "5-minute candles"
                : "Hourly candles"}
          </h2>
          <p>CoinGecko price for {pool.baseSymbol} in dollars. Volume is the bars along the bottom.</p>
        </div>
        <CandleChart candles={detail.candles} />
      </section>

      <section className="grid-2 section">
        <article className="card">
          <div className="card-head">
            <h2 data-tip="Wallets that bought and later sold. The time is first buy to first sell.">Who sold</h2>
            <p>Time from the first buy to the first sell.</p>
          </div>
          <div className="tape">
            {(tape?.exits ?? []).slice(0, 16).map((exit, index) => (
              <div key={`${exit.wallet}-${index}`} className="tape-row">
                <span className="mono">{formatDuration(exit.exitSec)}</span>
                <a href={solscanAccount(exit.wallet)} target="_blank" rel="noreferrer">
                  {shortAddr(exit.wallet, 6, 6)}
                </a>
                <span className="pill sell">{formatUsd(exit.volumeUsd)}</span>
              </div>
            ))}
            {!tape?.exits.length && <p className="empty">Nobody who bought has sold yet.</p>}
          </div>
        </article>
        <article className="card">
          <div className="card-head">
            <h2 data-tip="Buyers with no sell yet. They still count in the time-to-sell clock.">Still holding</h2>
            <p>Still in as of {formatWhen(nowIso)}. They count in the half-sold time.</p>
          </div>
          <div className="tape">
            {(tape?.holding ?? [])
              .slice()
              .sort((a, b) => b.holdSec - a.holdSec)
              .slice(0, 16)
              .map((hold, index) => (
                <div key={`${hold.wallet}-${index}`} className="tape-row">
                  <span className="mono">{formatDuration(hold.holdSec)}</span>
                  <a href={solscanAccount(hold.wallet)} target="_blank" rel="noreferrer">
                    {shortAddr(hold.wallet, 6, 6)}
                  </a>
                  <span className="pill buy">{formatUsd(hold.volumeUsd)}</span>
                </div>
              ))}
            {!tape?.holding.length && <p className="empty">Everyone who bought has sold.</p>}
          </div>
        </article>
      </section>
    </div>
  );
}
