# Halflife

Two live clocks for the Solana long tail, built for the [CoinGecko × Superteam Long Tail hackathon](https://superteam.fun/earn/listing/long-tail-analytics-data-and-media-with-coingecko-data).

**Track: Analytics, Data & Media.** People come here to read how long Solana pools stay funded and how fast buyers sell. It is not a trading terminal, a wallet product, or an agent. Submit it on that listing so it is judged in the track it was built for.

**Liquidity half-life** is the age at which half of the indexed pools in a cohort have fallen under $1,000 of reserve.

**The exit clock** is how fast traders sell. Each wallet on a CoinGecko trade tape is timed from its first buy to its first sell. The main number keeps buyers who are still holding in the estimate, so the fast flippers are not treated as the whole crowd.

## Run it

```bash
npm install
cp env.example .env
npm run dev
```

Open http://localhost:3000. The app runs with no API key on CoinGecko's public onchain API.

The hackathon Analyst key unlocks `pro-api.coingecko.com`, including megafilter age bands and wallet profit and loss:

```
COINGECKO_API_KEY=your_key
COINGECKO_API_TIER=pro
```

`demo` uses `api.coingecko.com`. Leave the key unset and the app uses the public onchain API. Never commit a real key.

Check the math without the network:

```bash
npm run check
```

### Hosting

Run it on a VPS, or any machine that stays on and can hold files. The market build walks CoinGecko slowly on purpose (about 2.5 seconds between calls) so the first uncached page can take half a minute or more. Reserves are saved in `.data/` and responses in `.cache/`. Those folders have to persist between requests.

Vercel's serverless functions are a poor fit as this stands. A cold start has to redo that slow walk before the page can render, which runs past the usual function time limit, and the disk cache disappears when the function exits. A VPS process keeps the cache and the reserve history.

## How CoinGecko API is used

CoinGecko onchain data is the product, not a badge.

| What you see | Endpoint |
| --- | --- |
| New Solana pools, venue pages, and trending | `/onchain/networks/solana/new_pools`, `/dexes/{dex}/pools`, `/trending_pools`, paged until a short page |
| Busiest pools and age bands when an Analyst key is set | `/onchain/pools/megafilter` |
| Any token or mint from search | `/onchain/search/pools`, `/networks/solana/tokens/{address}/pools` |
| A pool’s reserve, price, volume, and trades | `/onchain/networks/solana/pools/{address}` and `/trades` |
| Price half-life from the high | `/onchain/networks/solana/pools/{address}/ohlcv/{minute\|hour}` |
| Token price and 24h change | `/onchain/simple/networks/solana/token_price/{address}` |
| GT score, holders, mint and freeze | `/onchain/networks/solana/tokens/{address}/info` |
| Wallet holdings' pools | `/onchain/networks/solana/tokens/{mint}/pools` |
| Wallet profit and loss (Analyst key) | `/onchain/networks/solana/wallets/{address}/pnl` |
| Tokenized stocks, ETFs, and commodities | `/rwas/list` |
| Logos, combined onchain price, and the copy gap | `/rwas/markets`, `/rwas/{id}?tokens=true`, `/coins/markets` |

Without a key the same paths are called on `https://api.geckoterminal.com/api/v2`, CoinGecko’s public onchain API. Responses cache on disk for a few minutes. A rate limit reuses the last good response for up to 15 minutes and the page says the snapshot is cached. Numbers are never filled in with placeholders.

Data by [Coingecko API](https://www.coingecko.com/en/api).

## How Solana is used

Every pool, trade, and candle is a Solana onchain market (`network = solana`). Pool accounts and trader wallets link to Solscan. The wallet page reads SPL and Token-2022 accounts from a Solana RPC (`SOLANA_RPC_URL`, or a public mainnet endpoint) and then loads each mint’s CoinGecko pool. Phantom can connect in the browser; pasting an address works the same way.

## Pages

- **Overview** — both clocks, the survival curve, trending pools, the tokenized copy gap, and the pool cards.
- **Exit clock** — the trader-exit distribution and the fastest buy-to-sell times.
- **Half-life** — age buckets, median reserve, and per-launchpad survival.
- **Pool** — that pool’s tape, candles, token facts, and price half-life from the high.
- **Assets** — how far the issuer tokens for one stock, ETF, or commodity sit apart, plus the searchable list.
- **Method** — the definitions, and what is deliberately left blank.

## Method, short version

Alive means `reserve_in_usd ≥ 1000`. The half-life uses every pool in the pull: new pools, venue pages (Pump.fun, PumpSwap, Raydium, Meteora, Orca, Moonshot), trending, and megafilter when an Analyst key is set. The walk stops when a page comes back short. Search can open any other Solana pool CoinGecko will return. Half-life is the interpolated age where the share of alive pools crosses 50%.

The exit clock uses wallet-level buy and sell timestamps. The headline is the Kaplan–Meier median when survival actually crosses 50%. Otherwise the face is labeled as the median of completed exits only.

Each refresh also stores reserves locally in `.data/` (gitignored). After a pool has been seen at least four times over five minutes, a falling reserve gets its own fitted half-life. A brand-new process does not pretend to have that history.

The full write-up is on the Method page, next to the live pool count for that run.

## Screenshots

Overview, with both clocks filled from the live CoinGecko pull:

![Overview](docs/overview.png)

Exit clock, with the buy-to-sell distribution:

![Exit clock](docs/exit-clock.png)
