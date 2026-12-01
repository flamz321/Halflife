import { CopyBoard, gapSentence, widestGap } from "@/components/CopyBoard";
import { RwaBrowser } from "@/components/RwaBrowser";
import { loadRwaSummary } from "@/lib/facts";
import { loadCopyBoard } from "@/lib/rwa";

export const dynamic = "force-dynamic";
export const metadata = { title: "Tokenized assets" };

export default async function AssetsPage() {
  const [rwa, copies] = await Promise.all([
    loadRwaSummary().catch(() => null),
    loadCopyBoard().catch(() => []),
  ]);
  const lead = widestGap(copies);

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <p className="kicker" data-tip="Tokenized stocks, ETFs, and commodities. The number on each card is how far that name's issuer tokens have drifted from each other.">
            Tokenized assets
          </p>
          <h1>
            How far the <span className="accent">copies</span> have drifted.
          </h1>
          <p className="deck">
            {lead
              ? gapSentence(lead)
              : "A stock can be issued more than once. This page compares those tokens. It does not feed the pool clocks."}
            {rwa ? ` The list below has ${rwa.total.toLocaleString("en-US")} names.` : ""}
          </p>
        </div>
      </header>

      <section className="section" style={{ marginTop: 0 }}>
        <CopyBoard assets={copies} />
      </section>

      <section className="section card">
        <div className="card-head">
          <h2 data-tip="Every name on CoinGecko's tokenized list. A card opens that name's copies.">The list</h2>
          <p>
            {rwa
              ? `${rwa.stocks.toLocaleString("en-US")} stocks, ${rwa.etfs.toLocaleString("en-US")} ETFs, ${rwa.commodities} commodities.`
              : "The list did not load."}
          </p>
        </div>
        {rwa ? <RwaBrowser assets={rwa.assets} /> : <p className="empty">The list did not load. Try again in a minute.</p>}
      </section>
    </div>
  );
}
