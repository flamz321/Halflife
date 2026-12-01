import Link from "next/link";
import { notFound } from "next/navigation";
import { gapSentence } from "@/components/CopyBoard";
import { Mark } from "@/components/Mark";
import { formatPct, formatUsd, solscanToken } from "@/lib/format";
import { isRwaId, loadRwaGap, priceBasis, tradedCopies } from "@/lib/rwa";

export const dynamic = "force-dynamic";

export default async function AssetPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isRwaId(id)) notFound();
  const asset = await loadRwaGap(id).catch(() => null);
  if (!asset) notFound();

  const basis = priceBasis(asset);
  const spread = tradedCopies(asset);
  const low = spread.length >= 2 ? Math.min(...spread.map((copy) => copy.price!)) : null;
  const high = spread.length >= 2 ? Math.max(...spread.map((copy) => copy.price!)) : null;
  const showSpread = low != null && high != null && basis != null && (high - low) / basis >= 0.003;

  return (
    <div className="page">
      <Link className="back" href="/assets" data-tip="Back to the tokenized list and the widest gaps.">
        ← All tokenized assets
      </Link>
      <header className="page-head" style={{ marginTop: 12 }}>
        <div className="token-hero">
          <Mark src={asset.image} letter={asset.symbol || asset.name} />
          <div>
            <p className="kicker" data-tip="One real-world name, and every token CoinGecko lists for it. The gap is this page's number.">
              {asset.assetType === "etf" ? "ETF" : asset.assetType === "commodity" ? "Commodity" : "Stock"} · {asset.symbol}
            </p>
            <h1>{asset.name}</h1>
            <p className="deck">{gapSentence(asset)}</p>
          </div>
        </div>
      </header>

      <section className="stat-row" style={{ marginBottom: 16 }}>
        <span data-tip="CoinGecko's combined onchain price for this name, across its tokens. Not the stock-exchange price.">
          Onchain price
          <strong>{formatUsd(asset.price)}</strong>
        </span>
        <span data-tip="Change in that combined onchain price over the last 24 hours.">
          24h change
          <strong className={asset.change24h != null && asset.change24h < 0 ? "down" : "up"}>
            {asset.change24h == null ? "—" : `${asset.change24h >= 0 ? "+" : ""}${formatPct(asset.change24h, 1)}`}
          </strong>
        </span>
        <span data-tip="Combined onchain trading volume for this name over the last 24 hours.">
          24h volume
          <strong>{formatUsd(asset.volume)}</strong>
        </span>
        <span data-tip="How far the dearest traded copy sits above the cheapest traded copy. Listings with almost no 24-hour volume are left out of this number.">
          Copy gap
          <strong>{asset.gapPct == null ? "—" : formatPct(asset.gapPct, asset.gapPct < 1 ? 2 : 1)}</strong>
        </span>
      </section>

      {showSpread && low != null && high != null && (
        <div className="card section" style={{ marginTop: 0 }} data-tip="Each dot is one issuer people actually traded. Left is the cheapest of those, right is the dearest. Listings with almost no volume are left off this line.">
          <div className="spread">
            <i />
            {spread.map((copy) => (
              <b key={copy.coinId} style={{ left: `${((copy.price! - low) / (high - low)) * 100}%` }} />
            ))}
          </div>
          <p className="note" style={{ margin: 0 }}>
            {formatUsd(low)} cheapest traded · {formatUsd(high)} dearest traded
          </p>
        </div>
      )}

      <section className="card section">
        <div className="card-head">
          <h2 data-tip="Each row is a different issuer's token for the same name. Prices are that token's own CoinGecko market, not the combined price above.">
            The copies
          </h2>
        </div>
        {asset.copies.length === 0 ? (
          <p className="empty">CoinGecko did not list tokens for this name.</p>
        ) : (
          <div className="copy-list">
            {asset.copies.map((copy) => {
              const above = basis && copy.price ? ((copy.price - basis) / basis) * 100 : null;
              const place =
                above == null ? "—" : Math.abs(above) < 0.05 ? "in line" : above < 0 ? `${formatPct(Math.abs(above), Math.abs(above) < 1 ? 2 : 1)} below` : `${formatPct(above, above < 1 ? 2 : 1)} above`;
              return (
                <article key={copy.coinId} className="copy-row" data-tip={`${copy.name} from ${copy.issuer}. ${copy.solana ? "It has a Solana token." : "No Solana token on this row."}`}>
                  <span className="token">
                    <Mark src={copy.image || asset.image} letter={copy.symbol || copy.issuer} />
                    <span>
                      <b>{copy.issuer}</b>
                      <small>{copy.symbol} · {copy.name}</small>
                    </span>
                  </span>
                  <span className="num" data-tip="This issuer's token price.">{formatUsd(copy.price)}</span>
                  <span className="num" data-tip="How this copy compares with the cheapest token that actually traded today.">
                    {place}
                  </span>
                  <span className="num" data-tip="This token's own 24-hour trading volume.">{formatUsd(copy.volume)}</span>
                  <span className="copy-chains">
                    {copy.solana ? (
                      <a href={solscanToken(copy.solana)} target="_blank" rel="noreferrer" data-tip="The Solana mint for this copy, on Solscan.">
                        Solana
                      </a>
                    ) : (
                      <span data-tip="CoinGecko did not list a Solana mint for this copy.">No Solana mint</span>
                    )}
                    {copy.chains.slice(0, 2).map((chain) => (
                      <span key={chain}>{chain}</span>
                    ))}
                  </span>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
