export default function Loading() {
  return (
    <div className="page skeleton">
      <p className="kicker">Solana</p>
      <h1>Loading Solana pools…</h1>
      <div className="pulse" />
      <div className="pulse" style={{ height: 180 }} />
    </div>
  );
}
