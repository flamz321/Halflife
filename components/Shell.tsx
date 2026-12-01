"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { usePathname } from "next/navigation";

const NAV = [
  { href: "/", label: "Overview", tip: "Both clocks, the survival chart, trending pools, the tokenized copy gap, and every Solana pool in this pull." },
  { href: "/clock", label: "Exit clock", tip: "How long buyers wait before they sell. Holders are included, so the fastest flips are not treated as everyone." },
  { href: "/liquidity", label: "Half-life", tip: "How old pools are when half of them fall under $1,000. Broken out by age and launchpad." },
  { href: "/assets", label: "Assets", tip: "Tokenized stocks, ETFs, and commodities. Compares the issuer tokens for one name and shows how far their prices sit apart." },
  { href: "/wallet", label: "Wallet", tip: "Read a Solana address: token accounts from the chain, then each token's main CoinGecko pool." },
  { href: "/method", label: "Method", tip: "The definitions, what is counted, and what is left blank on purpose." },
];

export function Shell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const current = useRef<HTMLElement | null>(null);
  const [tip, setTip] = useState<{ text: string; top: number; left: number } | null>(null);

  function place(el: HTMLElement) {
    const text = el.getAttribute("data-tip");
    if (!text) return;
    const rect = el.getBoundingClientRect();
    const width = 300;
    const left = Math.max(12, Math.min(rect.left, window.innerWidth - width - 12));
    const below = rect.bottom + 10;
    const top = below + 90 > window.innerHeight ? Math.max(12, rect.top - 78) : below;
    current.current = el;
    setTip({ text, top, left });
  }

  function fromEvent(event: React.SyntheticEvent) {
    const el = (event.target as HTMLElement | null)?.closest?.("[data-tip]") as HTMLElement | null;
    if (!el) return;
    if (current.current === el) return;
    place(el);
  }

  function clear(event: React.SyntheticEvent) {
    const el = (event.target as HTMLElement | null)?.closest?.("[data-tip]") as HTMLElement | null;
    if (!el || current.current !== el) return;
    const next = "relatedTarget" in event ? (event as React.FocusEvent).relatedTarget : null;
    if (next instanceof Node && el.contains(next)) return;
    current.current = null;
    setTip(null);
  }

  return (
    <div className="shell" onMouseOver={fromEvent} onMouseOut={clear} onFocus={fromEvent} onBlur={clear}>
      <header className="topnav">
        <Link href="/" className="brand" data-tip="Halflife. Two clocks for Solana pools: how long liquidity lasts, and how fast people sell.">
          <span className="brand-mark">½</span>
          <span className="brand-name">
            Half<em>life</em>
          </span>
        </Link>
        <nav className="nav">
          {NAV.map((item) => {
            const active = item.href === "/" ? path === "/" : path.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={active ? "active" : undefined}
                aria-current={active ? "page" : undefined}
                data-tip={item.tip}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>
      </header>
      <div className="main">{children}</div>
      <footer className="site-foot">
        <div className="wrap">
          <a
            href="https://www.coingecko.com/en/api"
            target="_blank"
            rel="noreferrer"
            data-tip="Required credit. The numbers on this site come from the CoinGecko API."
          >
            Data by Coingecko API
          </a>
          . Solana pool, trade, and wallet figures on this page are calculated from that data.
        </div>
      </footer>
      {tip && (
        <div className="tip-pop" role="tooltip" style={{ top: tip.top, left: tip.left }}>
          {tip.text}
        </div>
      )}
    </div>
  );
}
