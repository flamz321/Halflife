import { NextRequest, NextResponse } from "next/server";
import { cgGet, apiMode } from "@/lib/coingecko";
import { loadWalletPnl } from "@/lib/facts";
import { parsePools } from "@/lib/pools";
import { isSolanaAddress, readWallet } from "@/lib/solana";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const address = request.nextUrl.searchParams.get("address")?.trim() ?? "";
  if (!isSolanaAddress(address)) {
    return NextResponse.json({ error: "That is not a Solana address." }, { status: 400 });
  }

  try {
    const wallet = await readWallet(address);
    const sane = wallet.tokens.filter(
      (token) => token.decimals >= 5 && token.decimals <= 9 && token.uiAmount >= 0.000001 && token.uiAmount < 50_000_000,
    );
    const pool = sane.length ? sane : wallet.tokens;
    const risky = pool.filter((token) => !token.stable);
    const chosen = (risky.length ? risky : pool).slice(0, 5);
    const holdings = [];

    for (const token of chosen) {
      let pool = null;
      try {
        const { body } = await cgGet(
          `/networks/solana/tokens/${token.mint}/pools?page=1&include=base_token,quote_token,dex`,
        );
        const pools = parsePools(body, Date.now(), false);
        const matching = pools.filter((item) => item.baseAddress === token.mint);
        const best = (matching.length ? matching : pools).sort((a, b) => b.reserveUsd - a.reserveUsd)[0];
        if (best) {
          pool = {
            address: best.address,
            baseSymbol: best.baseSymbol,
            quoteSymbol: best.quoteSymbol,
            name: best.name,
            launchpad: best.launchpad,
            reserveUsd: best.reserveUsd,
            alive: best.alive,
            ageSec: best.ageSec,
            priceHalfLifeSec: best.priceHalfLifeSec,
            sellPressureH1: best.sellPressureH1,
            image: best.image,
          };
        }
      } catch {
        pool = null;
      }
      holdings.push({ mint: token.mint, uiAmount: token.uiAmount, stable: token.stable, pool });
    }

    let pnl = null;
    let pnlNote: string | null = null;
    try {
      pnl = await loadWalletPnl(address);
      if (!pnl) pnlNote = "CoinGecko returned no profit and loss for this wallet.";
    } catch {
      pnlNote = apiMode().official
        ? "Wallet profit and loss did not load."
        : "Wallet profit and loss is on the Analyst plan. Paste the hackathon key to turn it on.";
    }

    return NextResponse.json({
      sol: wallet.sol,
      skipped: Math.max(0, wallet.tokens.length - chosen.length),
      holdings,
      pnl,
      pnlNote,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Solana RPC failed";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
