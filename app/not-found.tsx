import Link from "next/link";

export default function NotFound() {
  return (
    <div className="page">
      <div className="card">
        <p className="kicker">Missing</p>
        <h1>That pool is not on CoinGecko.</h1>
        <p className="deck">CoinGecko does not have a Solana pool at that address.</p>
        <Link className="btn" href="/">
          Back to the clocks
        </Link>
      </div>
    </div>
  );
}
