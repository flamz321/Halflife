const TOKEN_PROGRAM = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";
const TOKEN_2022 = "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb";

const STABLES = new Set([
  "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
  "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB",
  "So11111111111111111111111111111111111111112",
  "mSoLzYCxHdYgdzU16g5QSh3i5K3z3KZK7ytfqcJm7So",
  "J1toso1uCk3RLmjorhTtrVwY9HJ7X8V9yYac6Y7kGCPn",
  "USD1ttGY1N17NEEHLmELoaybF6NWUBxTonTZk7pkeQ",
]);

export function isSolanaAddress(value: string): boolean {
  return /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(value);
}

export function isStableOrSol(mint: string): boolean {
  return STABLES.has(mint);
}

type ParsedAccount = {
  account?: {
    data?: {
      parsed?: {
        info?: {
          mint?: string;
          tokenAmount?: { uiAmount?: number | null; decimals?: number; amount?: string };
        };
      };
    };
  };
};

async function rpc<T>(method: string, params: unknown[]): Promise<T> {
  const url = process.env.SOLANA_RPC_URL?.trim() || "https://api.mainnet-beta.solana.com";
  const response = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "User-Agent": "halflife-hackathon/1.0",
    },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    signal: AbortSignal.timeout(12_000),
    cache: "no-store",
  });
  if (!response.ok) throw new Error(`Solana RPC returned ${response.status}`);
  const json = (await response.json()) as { result?: T; error?: { message?: string } };
  if (json.error) throw new Error(json.error.message || "Solana RPC error");
  return json.result as T;
}

export async function readWallet(owner: string): Promise<{
  sol: number;
  tokens: { mint: string; uiAmount: number; decimals: number; stable: boolean }[];
}> {
  const [lamports, legacy, token2022] = await Promise.all([
    rpc<{ value: number }>("getBalance", [owner]).catch(() => ({ value: 0 })),
    rpc<{ value: ParsedAccount[] }>("getTokenAccountsByOwner", [
      owner,
      { programId: TOKEN_PROGRAM },
      { encoding: "jsonParsed" },
    ]),
    rpc<{ value: ParsedAccount[] }>("getTokenAccountsByOwner", [
      owner,
      { programId: TOKEN_2022 },
      { encoding: "jsonParsed" },
    ]).catch(() => ({ value: [] as ParsedAccount[] })),
  ]);

  const tokens: { mint: string; uiAmount: number; decimals: number; stable: boolean }[] = [];
  for (const row of [...(legacy?.value ?? []), ...(token2022?.value ?? [])]) {
    const info = row.account?.data?.parsed?.info;
    const mint = info?.mint;
    const uiAmount = info?.tokenAmount?.uiAmount ?? 0;
    const decimals = info?.tokenAmount?.decimals ?? 0;
    if (!mint || !uiAmount || uiAmount <= 0) continue;
    tokens.push({ mint, uiAmount, decimals, stable: isStableOrSol(mint) });
  }
  tokens.sort((a, b) => b.uiAmount - a.uiAmount);
  return { sol: (lamports?.value ?? 0) / 1_000_000_000, tokens };
}
