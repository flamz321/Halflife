"use client";

import { useState } from "react";
import Link from "next/link";
import { formatDuration, formatPct, formatUsd, shortAddr } from "@/lib/format";

type Holding = {
  mint: string;
  uiAmount: number;
  stable: boolean;
  pool: null | {
    address: string;
    baseSymbol: string;
    quoteSymbol: string;
    name: string;
    launchpad: string;
    reserveUsd: number;
    alive: boolean;
    ageSec: number;
    priceHalfLifeSec: number | null;
    sellPressureH1: number | null;
    image: string | null;
  };
};

export function WalletForm() {
  const [address, setAddress] = useState("");
  const [sol, setSol] = useState<number | null>(null);
  const [rows, setRows] = useState<Holding[] | null>(null);
  const [skipped, setSkipped] = useState(0);
  const [pnlNote, setPnlNote] = useState("");
  const [pnl, setPnl] = useState<{ totalUsd: number | null; realizedUsd: number | null; unrealizedUsd: number | null } | null>(null);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  async function load(nextAddress: string) {
    setPending(true);
    setError("");
    try {
      const response = await fetch(`/api/wallet?address=${encodeURIComponent(nextAddress.trim())}`);
      const body = (await response.json()) as {
        error?: string;
        sol?: number;
        skipped?: number;
        holdings?: Holding[];
        pnl?: { totalUsd: number | null; realizedUsd: number | null; unrealizedUsd: number | null } | null;
        pnlNote?: string | null;
      };
      if (!response.ok) throw new Error(body.error || "Could not read that wallet");
      setSol(body.sol ?? null);
      setSkipped(body.skipped ?? 0);
      setRows(body.holdings ?? []);
      setPnl(body.pnl ?? null);
      setPnlNote(body.pnlNote ?? "");
    } catch (err) {
      setRows(null);
      setError(err instanceof Error ? err.message : "Could not read that wallet");
    } finally {
      setPending(false);
    }
  }

  async function connect() {
    const provider = (window as Window & { solana?: { isPhantom?: boolean; connect: () => Promise<{ publicKey: { toString: () => string } }> } }).solana;
    if (!provider?.isPhantom) {
      setError("Phantom is not available in this browser. Paste a Solana address instead.");
      return;
    }
    const result = await provider.connect();
    const next = result.publicKey.toString();
    setAddress(next);
    await load(next);
  }

  return (
    <div>
      <form
        className="field"
        onSubmit={(event) => {
          event.preventDefault();
          void load(address);
        }}
      >
        <input
          value={address}
          onChange={(event) => setAddress(event.target.value)}
          placeholder="Solana address"
          aria-label="Solana address"
          spellCheck={false}
          data-tip="A Solana wallet address. We read its SOL and token accounts, then look up each token's main pool."
        />
        <button className="btn" type="submit" disabled={pending} data-tip="Fetch this address from Solana, then match tokens to CoinGecko pools.">
          {pending ? "Reading…" : "Read wallet"}
        </button>
        <button className="btn ghost" type="button" onClick={() => void connect()} disabled={pending} data-tip="Use the Phantom browser wallet instead of pasting an address.">
          Connect Phantom
        </button>
      </form>
      {error && <p className="notes">{error}</p>}
      {sol != null && (
        <p className="note">
          {sol.toLocaleString("en-US", { maximumFractionDigits: 3 })} SOL on this address.
          {skipped > 0 ? ` ${skipped} other token accounts were not included.` : ""}
          {pnl
            ? ` Profit and loss: ${formatUsd(pnl.totalUsd)} total, ${formatUsd(pnl.realizedUsd)} realized, ${formatUsd(pnl.unrealizedUsd)} still open.`
            : pnlNote
              ? ` ${pnlNote}`
              : ""}
        </p>
      )}
      {rows && (
        <div className="table-wrap" style={{ marginTop: 16 }}>
          <table>
            <thead>
              <tr>
                <th data-tip="The token and the pool CoinGecko has for it.">Holding</th>
                <th data-tip="How many of this token the wallet holds, from Solana.">Balance</th>
                <th data-tip="Dollars still in that token's main pool.">Pool reserve</th>
                <th data-tip="How old that pool is.">Age</th>
                <th data-tip="How fast that token's price fell by half. Blank if it has not.">Price halved</th>
                <th data-tip="Share of last-hour trades in that pool that were sells.">Sells, 1h</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.mint}>
                  <td>
                    {row.pool ? (
                      <Link href={`/pool/${row.pool.address}`} className="token">
                        {row.pool.image ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={row.pool.image} alt="" />
                        ) : (
                          <span className="avatar">{row.pool.baseSymbol.slice(0, 1)}</span>
                        )}
                        <span>
                          <b>{row.pool.baseSymbol}</b>
                          <small>
                            {row.pool.launchpad} · {shortAddr(row.mint)}
                          </small>
                        </span>
                      </Link>
                    ) : (
                      <span>
                        <b>{shortAddr(row.mint, 6, 6)}</b>
                        <small className="faint"> No CoinGecko pool</small>
                      </span>
                    )}
                  </td>
                  <td className="num">{row.uiAmount.toLocaleString("en-US", { maximumFractionDigits: 4 })}</td>
                  <td className="num">{row.pool ? formatUsd(row.pool.reserveUsd) : "—"}</td>
                  <td className="num">{row.pool ? formatDuration(row.pool.ageSec) : "—"}</td>
                  <td className="num">{row.pool ? formatDuration(row.pool.priceHalfLifeSec) : "—"}</td>
                  <td className="num">{row.pool?.sellPressureH1 == null ? "—" : formatPct(row.pool.sellPressureH1 * 100)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!rows.length && <p className="empty">This address has no SPL token accounts.</p>}
        </div>
      )}
    </div>
  );
}
