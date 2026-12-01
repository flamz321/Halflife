"use client";

export default function ErrorState({ error, reset }: { error: Error; reset: () => void }) {
  return (
    <div className="page">
      <div className="card">
        <p className="kicker">CoinGecko</p>
        <h1>The data did not load.</h1>
        <p className="deck">{error.message}</p>
        <button className="btn" onClick={reset} type="button">
          Try again
        </button>
      </div>
    </div>
  );
}
