export function formatUsd(value: number | null | undefined, digits = 0): string {
  if (value == null || !Number.isFinite(value)) return "—";
  const abs = Math.abs(value);
  const sign = value < 0 ? "−" : "";
  if (abs >= 1_000_000_000) return `${sign}$${(abs / 1_000_000_000).toFixed(2)}B`;
  if (abs >= 1_000_000) return `${sign}$${(abs / 1_000_000).toFixed(2)}M`;
  if (abs >= 10_000) return `${sign}$${Math.round(abs).toLocaleString("en-US")}`;
  if (abs >= 1_000) return `${sign}$${abs.toLocaleString("en-US", { maximumFractionDigits: digits })}`;
  if (abs >= 1) return `${sign}$${abs.toFixed(Math.max(digits, 2))}`;
  if (abs >= 0.01) return `${sign}$${abs.toFixed(3)}`;
  if (abs === 0) return "$0";
  return `${sign}<$0.01`;
}

export function formatDuration(seconds: number | null | undefined): string {
  if (seconds == null || !Number.isFinite(seconds) || seconds < 0) return "—";
  const s = Math.round(seconds);
  if (s < 90) return `${s}s`;
  const m = Math.floor(s / 60);
  const rs = s % 60;
  if (s < 90 * 60) return rs ? `${m}m ${rs.toString().padStart(2, "0")}s` : `${m}m`;
  const h = Math.floor(s / 3600);
  const rm = Math.floor((s % 3600) / 60);
  if (s < 48 * 3600) return `${h}h ${rm.toString().padStart(2, "0")}m`;
  const d = s / 86400;
  return `${d.toFixed(d >= 10 ? 0 : 1)}d`;
}

export function formatClock(seconds: number | null | undefined): { main: string; unit: string } {
  if (seconds == null || !Number.isFinite(seconds) || seconds < 0) return { main: "—", unit: "" };
  const s = Math.round(seconds);
  if (s < 90) return { main: String(s), unit: "sec" };
  if (s < 90 * 60) {
    const m = Math.floor(s / 60);
    const rs = s % 60;
    return { main: rs ? `${m}:${rs.toString().padStart(2, "0")}` : String(m), unit: rs ? "min" : "min" };
  }
  if (s < 48 * 3600) {
    const h = Math.floor(s / 3600);
    const rm = Math.floor((s % 3600) / 60);
    return { main: `${h}:${rm.toString().padStart(2, "0")}`, unit: "hr" };
  }
  const d = s / 86400;
  return { main: d.toFixed(d >= 10 ? 0 : 1), unit: "days" };
}

export function formatPct(value: number | null | undefined, digits = 0): string {
  if (value == null || !Number.isFinite(value)) return "—";
  return `${Math.round(value * 10 ** digits) / 10 ** digits}%`;
}

export function shortAddr(address: string, head = 4, tail = 4): string {
  if (!address) return "—";
  if (address.length <= head + tail + 1) return address;
  return `${address.slice(0, head)}…${address.slice(-tail)}`;
}

export function formatWhen(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
    timeZone: "UTC",
  }) + " UTC";
}

export function num(value: unknown): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "string" && value.trim() !== "") {
    const n = Number(value);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

export function median(values: number[]): number | null {
  const xs = values.filter((v) => Number.isFinite(v)).sort((a, b) => a - b);
  if (!xs.length) return null;
  const mid = Math.floor(xs.length / 2);
  if (xs.length % 2) return xs[mid];
  return (xs[mid - 1] + xs[mid]) / 2;
}

export function solscanAccount(address: string): string {
  return `https://solscan.io/account/${address}`;
}

export function solscanToken(address: string): string {
  return `https://solscan.io/token/${address}`;
}

export function geckoTerminalPool(address: string): string {
  return `https://www.geckoterminal.com/solana/pools/${address}`;
}
