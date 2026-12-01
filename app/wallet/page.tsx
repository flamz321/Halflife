import { WalletForm } from "@/components/WalletForm";

export const metadata = { title: "Wallet" };

export default function WalletPage() {
  return (
    <div className="page">
      <header className="page-head">
        <div>
          <p className="kicker" data-tip="Paste an address or connect Phantom. We read the chain, then CoinGecko.">Wallet</p>
          <h1>What this wallet holds.</h1>
          <p className="deck">
            Paste a Solana address, or connect Phantom. We look up each token&apos;s main pool on CoinGecko and show its age, reserve, and how much of the last hour was sells. Stablecoins and wrapped SOL are skipped when the wallet holds other tokens.
          </p>
        </div>
      </header>
      <section className="card">
        <WalletForm />
      </section>
    </div>
  );
}
