export type TxWindow = {
  buys: number;
  sells: number;
  buyers: number;
  sellers: number;
};

export type Pool = {
  address: string;
  name: string;
  dex: string;
  launchpadId: string;
  launchpad: string;
  createdAt: string;
  ageSec: number;
  reserveUsd: number;
  fdvUsd: number | null;
  priceUsd: number | null;
  priceChange: Partial<Record<"m5" | "m15" | "m30" | "h1" | "h6" | "h24", number>>;
  volume: Partial<Record<"m5" | "m15" | "m30" | "h1" | "h6" | "h24", number>>;
  tx: Partial<Record<"m5" | "m15" | "m30" | "h1" | "h6" | "h24", TxWindow>>;
  baseSymbol: string;
  quoteSymbol: string;
  baseAddress: string;
  quoteAddress: string;
  image: string | null;
  coinId: string | null;
  alive: boolean;
  sellPressureH1: number | null;
  priceHalfLifeSec: number | null;
  survival: boolean;
  liquidityHalfLifeSec: number | null;
  snapshotCount: number;
};

export type AgeBucket = {
  label: string;
  minH: number;
  maxH: number;
  midH: number;
  n: number;
  alive: number;
  rate: number | null;
  medianReserve: number | null;
};

export type LaunchpadStat = {
  id: string;
  name: string;
  n: number;
  alive: number;
  survival: number | null;
  halfLifeSec: number | null;
  medianReserve: number | null;
};

export type ExitObservation = {
  wallet: string;
  exitSec: number;
  volumeUsd: number;
  poolAddress: string;
  poolName: string;
  baseSymbol: string;
};

export type HoldObservation = {
  wallet: string;
  holdSec: number;
  volumeUsd: number;
  poolAddress: string;
  poolName: string;
  baseSymbol: string;
};

export type ExitBin = { label: string; maxSec: number; count: number };

export type ExitStats = {
  poolAddress: string;
  poolName: string;
  baseSymbol: string;
  trades: number;
  windowSec: number | null;
  buyers: number;
  exited: number;
  stillIn: number;
  medianExitSec: number | null;
  kmMedianExitSec: number | null;
  sellUsd: number;
  buyUsd: number;
  netExitUsdPerMin: number | null;
  exits: ExitObservation[];
  holding: HoldObservation[];
  bins: ExitBin[];
};

export type MarketExit = {
  medianExitSec: number | null;
  kmMedianExitSec: number | null;
  buyers: number;
  exited: number;
  stillIn: number;
  pools: number;
  bins: ExitBin[];
  fastest: ExitObservation[];
};

export type MarketReport = {
  fetchedAt: string;
  stale: boolean;
  source: string;
  official: boolean;
  megafilter: boolean;
  pools: Pool[];
  survivalPools: number;
  buckets: AgeBucket[];
  halfLifeSec: number | null;
  byLaunchpad: LaunchpadStat[];
  tapes: ExitStats[];
  trending: Pool[];
  marketExit: MarketExit;
  notes: string[];
};

export type Candle = {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
};

export type PoolDetail = {
  pool: Pool;
  tape: ExitStats | null;
  candles: Candle[];
  candleTimeframe: "minute" | "hour";
  priceHalfLifeFromHighSec: number | null;
  drawdownFromHigh: number | null;
  snaps: { t: number; reserve: number }[];
  facts: TokenFacts | null;
};

export type TokenFacts = {
  priceUsd: number | null;
  change24h: number | null;
  gtScore: number | null;
  holders: number | null;
  mintRevoked: boolean | null;
  freezeRevoked: boolean | null;
};

export type WalletPnl = {
  totalUsd: number | null;
  realizedUsd: number | null;
  unrealizedUsd: number | null;
};

export type RwaAsset = {
  id: string;
  symbol: string;
  name: string;
  assetType: string;
};

export type RwaSummary = {
  total: number;
  stocks: number;
  etfs: number;
  commodities: number;
  assets: RwaAsset[];
};

export type RwaQuote = {
  id: string;
  image: string | null;
  price: number | null;
  change24h: number | null;
  volume: number | null;
};

export type RwaCopy = {
  coinId: string;
  symbol: string;
  name: string;
  issuer: string;
  price: number | null;
  volume: number | null;
  change24h: number | null;
  image: string | null;
  solana: string | null;
  chains: string[];
};

/** One real-world name and the tokens that track it. gapPct is how far the dearest copy sits above the cheapest. */
export type RwaGap = {
  id: string;
  symbol: string;
  name: string;
  assetType: string;
  image: string | null;
  price: number | null;
  change24h: number | null;
  volume: number | null;
  copies: RwaCopy[];
  /** Gap across copies with real 24-hour volume. Falls back to every priced copy when fewer than two traded. */
  gapPct: number | null;
  traded: boolean;
  dearIssuer: string | null;
  cheapIssuer: string | null;
  leader: string | null;
  stray: { issuer: string; gapPct: number } | null;
  offScale: number;
};
