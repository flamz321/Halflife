import type { AgeBucket, ExitBin } from "@/lib/types";
import { formatPct, formatUsd } from "@/lib/format";

export function SurvivalChart({ buckets, halfLifeSec }: { buckets: AgeBucket[]; halfLifeSec: number | null }) {
  const rows = buckets.filter((bucket) => bucket.n > 0 && bucket.rate != null);
  if (!rows.length) return <p className="empty">No age buckets yet.</p>;
  const w = 760;
  const h = 280;
  const pad = { l: 42, r: 16, t: 16, b: 36 };
  const innerW = w - pad.l - pad.r;
  const innerH = h - pad.t - pad.b;
  const x = (index: number) => pad.l + (rows.length === 1 ? innerW / 2 : (index / (rows.length - 1)) * innerW);
  const y = (rate: number) => pad.t + (1 - rate) * innerH;
  const d = rows.map((bucket, index) => `${index === 0 ? "M" : "L"} ${x(index)} ${y(bucket.rate ?? 0)}`).join(" ");
  const halfIndex = (() => {
    if (halfLifeSec == null) return null;
    const hours = halfLifeSec / 3600;
    let best = 0;
    let bestDist = Infinity;
    rows.forEach((bucket, index) => {
      const dist = Math.abs(bucket.midH - hours);
      if (dist < bestDist) {
        bestDist = dist;
        best = index;
      }
    });
    return best;
  })();

  return (
    <svg viewBox={`0 0 ${w} ${h}`} width="100%" role="img" aria-label="Share of pools still above one thousand dollars of reserve, by age">
      {[0, 0.25, 0.5, 0.75, 1].map((tick) => (
        <g key={tick}>
          <line x1={pad.l} x2={w - pad.r} y1={y(tick)} y2={y(tick)} stroke="rgba(246,243,236,0.08)" />
          <text x={pad.l - 8} y={y(tick) + 4} textAnchor="end" fill="#706b62" fontSize="11">
            {Math.round(tick * 100)}%
          </text>
        </g>
      ))}
      <line x1={pad.l} x2={w - pad.r} y1={y(0.5)} y2={y(0.5)} stroke="#e6a45c" strokeDasharray="4 4" opacity="0.8" />
      <path d={d} fill="none" stroke="#80e038" strokeWidth="2.4" />
      {rows.map((bucket, index) => (
        <g key={bucket.label}>
          <circle cx={x(index)} cy={y(bucket.rate ?? 0)} r="4" fill="#f6f3ec" />
          <text x={x(index)} y={h - 12} textAnchor="middle" fill="#a39e93" fontSize="11">
            {bucket.label}
          </text>
        </g>
      ))}
      {halfIndex != null && (
        <line x1={x(halfIndex)} x2={x(halfIndex)} y1={pad.t} y2={pad.t + innerH} stroke="#80e038" strokeDasharray="2 3" opacity="0.7" />
      )}
    </svg>
  );
}

export function ReserveChart({ buckets }: { buckets: AgeBucket[] }) {
  const rows = buckets.filter((bucket) => bucket.medianReserve != null && bucket.n > 0);
  const max = Math.max(1, ...rows.map((bucket) => bucket.medianReserve ?? 0));
  if (!rows.length) return <p className="empty">No reserve medians yet.</p>;
  return (
    <div className="bars" aria-label="Median reserve by age">
      {rows.map((bucket) => (
        <div className="col" key={bucket.label}>
          <b>{formatUsd(bucket.medianReserve)}</b>
          <div className="fill" style={{ height: `${Math.max(4, ((bucket.medianReserve ?? 0) / max) * 110)}px` }} />
          <small>{bucket.label}</small>
        </div>
      ))}
    </div>
  );
}

export function Histogram({ bins }: { bins: ExitBin[] }) {
  const max = Math.max(1, ...bins.map((bin) => bin.count));
  const total = bins.reduce((sum, bin) => sum + bin.count, 0);
  if (!total) return <p className="empty">Nobody in these trades has both bought and sold.</p>;
  return (
    <div className="bars amber" aria-label="How long after buying traders sold">
      {bins.map((bin) => (
        <div className="col" key={bin.label}>
          <b>{bin.count}</b>
          <div className="fill" style={{ height: `${Math.max(4, (bin.count / max) * 110)}px` }} />
          <small>{bin.label}</small>
        </div>
      ))}
    </div>
  );
}

export function RingStat({
  rate,
  value,
  label,
  sub,
}: {
  rate: number | null;
  value: string;
  label: string;
  sub: string;
}) {
  const pct = rate == null ? 0 : Math.max(0, Math.min(100, rate * 100));
  return (
    <article
      className="card flat ring-card"
      data-tip={`${label}. The ring is the share of these pools still above $1,000. The time is that venue's own half-life, blank when there are not enough ages.`}
    >
      <div
        className="ring"
        style={{ background: `conic-gradient(#80e038 ${pct}%, rgba(223,229,236,0.08) ${pct}% 100%)` }}
        aria-label={`${label} ${formatPct(pct)} still liquid`}
      >
        <span>{Math.round(pct)}%</span>
      </div>
      <div>
        <h3>{label}</h3>
        <p className="ring-value">{value}</p>
        <p className="muted">{sub}</p>
      </div>
    </article>
  );
}

export function CandleChart({
  candles,
}: {
  candles: { time: number; open: number; high: number; low: number; close: number; volume: number }[];
}) {
  if (candles.length < 2) return <p className="empty">CoinGecko has no candles for this pool yet.</p>;
  const w = 760;
  const h = 280;
  const pad = { l: 8, r: 8, t: 12, b: 36 };
  const highs = candles.map((c) => c.high);
  const lows = candles.map((c) => c.low);
  const max = Math.max(...highs);
  const min = Math.min(...lows);
  const span = max - min || max || 1;
  const innerW = w - pad.l - pad.r;
  const innerH = h - pad.t - pad.b - 40;
  const slot = innerW / candles.length;
  const y = (price: number) => pad.t + ((max - price) / span) * innerH;
  const maxVol = Math.max(1, ...candles.map((c) => c.volume));
  return (
    <svg viewBox={`0 0 ${w} ${h}`} width="100%" role="img" aria-label="Pool price candles from CoinGecko">
      {candles.map((candle, index) => {
        const up = candle.close >= candle.open;
        const color = up ? "#3dbe86" : "#ef6f62";
        const cx = pad.l + slot * index + slot / 2;
        return (
          <g key={candle.time}>
            <line x1={cx} x2={cx} y1={y(candle.high)} y2={y(candle.low)} stroke={color} strokeWidth="1" />
            <rect
              x={cx - Math.max(1, slot * 0.28)}
              y={y(Math.max(candle.open, candle.close))}
              width={Math.max(2, slot * 0.56)}
              height={Math.max(1, Math.abs(y(candle.open) - y(candle.close)))}
              fill={color}
            />
            <rect
              x={cx - Math.max(1, slot * 0.28)}
              y={h - 32 - (candle.volume / maxVol) * 28}
              width={Math.max(2, slot * 0.56)}
              height={Math.max(1, (candle.volume / maxVol) * 28)}
              fill={color}
              opacity="0.45"
            />
          </g>
        );
      })}
    </svg>
  );
}
