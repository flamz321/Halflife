import { ReportMeta } from "@/components/ReportMeta";
import { ALIVE_RESERVE_USD, BUCKETS } from "@/lib/metrics";
import { getMarket } from "@/lib/market";

export const dynamic = "force-dynamic";
export const metadata = { title: "Method" };

export default async function MethodPage({ searchParams }: { searchParams: Promise<{ refresh?: string }> }) {
  const { refresh } = await searchParams;
  const report = await getMarket({ force: refresh === "1" });

  return (
    <div className="page prose">
      <header className="page-head">
        <div>
          <p className="kicker">Method</p>
          <h1>How the times are calculated.</h1>
          <p className="deck">Both clocks come from CoinGecko&apos;s Solana pool data. The numbers are calculated here. They are not filled in by hand.</p>
        </div>
      </header>
      <ReportMeta report={report} />
      <h2 data-tip="This project is entered on one track: Analytics, Data and Media. The product is a reading.">Track</h2>
      <p>
        Analytics, Data &amp; Media. A person opens Halflife to read how long Solana pools stay funded, how fast buyers sell, and how far the copies of one tokenized stock have drifted. Pool search, candles, GT score, and holders are there so that reading is about a real pool. The site does not send a trade.
      </p>

      <h2 data-tip="The age where half the pools in this pull are under $1,000.">Liquidity half-life</h2>
      <p>
        A pool counts as alive when its reserve is at least ${ALIVE_RESERVE_USD.toLocaleString("en-US")}. That is enough money left that a trade can still happen. Pools under the line are marked thin.
      </p>
      <p>
        With an API key, this server walks every page CoinGecko will return for Solana: new pools, Pump.fun, PumpSwap, Raydium, Meteora, Orca, Moonshot, trending, and the Analyst megafilter by age and by 24-hour volume. It stops when a page comes back short. Search asks CoinGecko for any other mint or name, so a pool that is not in the pull can still be opened. The half-life uses every pool in the pull, including trending. This run used {report.survivalPools.toLocaleString("en-US")} pools. The exit clock reads trade tapes from the busiest and the newest of those pools. Open any pool for its own tape.
      </p>
      <p>
        Pools are grouped by age: {BUCKETS.map((bucket) => bucket.label).join(", ")}. In each group, the share alive is the count above $1,000 divided by the count in the group. Half-life is the age where that share crosses 50%. A group only counts if it has enough pools to not be a fluke. A launchpad card stays blank when that venue does not have enough ages.
      </p>
      <p>
        Without a key, the walk is shorter because the public API only allows a few calls a minute. Paste the key into <code>.env</code> and the same pages run at the Analyst pace, including megafilter.
      </p>
      <p>
        Each refresh also saves the reserve of every pool it sees. After four saves over at least five minutes, if the reserve is falling, that pool gets its own half-life. A fresh server has none of that history yet.
      </p>

      <h2 data-tip="How fast the token price fell by half. This is not the liquidity clock.">Price half-life</h2>
      <p>
        Reserve is the money in the pool. Price is separate. The table column &quot;Price halved&quot; uses CoinGecko&apos;s 5-minute, 1-hour, 6-hour, and 24-hour changes and finds when the price was double what it is now. It stays blank if the price has not fallen by half in a day.
      </p>
      <p>
        On a pool page, CoinGecko candles are used when they exist. The clock is the time from the high to the first later close at half that price or lower. If that close never shows up, the text says how far the price is from the high.
      </p>

      <h2 data-tip="Time from a wallet's first buy to its first later sell. People still holding are included.">Exit clock</h2>
      <p>
        For a few pools with real trading in the last hour, Halflife loads the CoinGecko trades. Each wallet starts at its first buy and stops at its first later sell.
      </p>
      <p>
        People who already sold would make the time look too short if they were the only ones counted. The main number includes people still holding. It is the time when half of buyers are out. If most are still in, the clock switches to the middle time of the people who sold, and the label says so.
      </p>
      <p>
        The sell share in the table is sells divided by buys plus sells over the last hour. That is a share, not a time. Net dollars per minute on the exit page is sell volume minus buy volume in the trades we loaded. It describes those trades. It does not say what the next hour will do.
      </p>

      <h2 data-tip="Onchain reads: pool accounts, trader wallets, and the wallet page's token accounts.">Solana</h2>
      <p>
        Every pool, trade, and candle is a Solana market. Pool and wallet addresses open on Solscan. The wallet page reads token accounts from Solana, then asks CoinGecko for each token&apos;s pool and, on the Analyst plan, that wallet&apos;s profit and loss.
      </p>

      <h2 data-tip="Which CoinGecko calls feed the pages, and what a key changes.">CoinGecko</h2>
      <p>
        With no key, requests go to CoinGecko&apos;s public onchain API. With <code>COINGECKO_API_KEY</code> and tier <code>pro</code>, requests go to the Analyst API and add age-filtered megafilter calls. A pool page also loads the token price with its 24-hour change, the GT score, holder count, and whether mint and freeze are turned off. Trending pools are shown on their own. Answers are saved for a few minutes. If CoinGecko rate-limits us, the last good answer is reused for up to fifteen minutes. Data by Coingecko API.
      </p>
      <p>
        The tokenized page is a different reading. CoinGecko lists each stock, ETF, and commodity, then the separate tokens that track it, each from its own issuer. The copy gap is how far those tokens sit apart, using only copies with at least $50,000 of volume in 24 hours. A listing with almost no volume is left out of that number, and mentioned if its price is far from the ones that traded. Logos and the combined onchain price come from the RWA market call. A Solana mint on a copy opens on Solscan. None of this goes into the pool clocks, and it is not a buy or sell score.
      </p>
      {report.notes.length > 0 && (
        <>
          <h2 data-tip="Notes from this fetch: rate limits, missing trades, or a half-life that did not cross 50 percent.">This run</h2>
          <ul>
            {report.notes.map((note) => (
              <li key={note}>{note}</li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
