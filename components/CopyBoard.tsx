import Link from "next/link";
import { Mark } from "@/components/Mark";
import { formatPct, formatUsd } from "@/lib/format";
import type { RwaGap } from "@/lib/types";

function gapText(value: number): string {
  return formatPct(Math.abs(value), Math.abs(value) < 1 ? 2 : 1);
}

export function gapSentence(asset: RwaGap): string {
  const count = asset.copies.length;
  const noun = count === 1 ? "token" : "tokens";
  if (!count) return `${asset.name} is on the list. CoinGecko did not return separate tokens for it.`;
  const volume = asset.leader ? ` Most of the volume is on ${asset.leader}.` : "";
  const stray = asset.stray
    ? ` ${asset.stray.issuer} has almost no volume and sits ${gapText(asset.stray.gapPct)} ${asset.stray.gapPct < 0 ? "below" : "above"} them.`
    : "";
  const scale =
    asset.offScale === 1
      ? " One listing is on a different price scale, so it is left out."
      : asset.offScale > 1
        ? ` ${asset.offScale} listings are on a different price scale, so they are left out.`
        : "";
  if (asset.gapPct == null) {
    const priced = asset.copies.filter((copy) => copy.price != null).length;
    if (!priced) return `${asset.name} has ${count} ${noun}. Separate prices did not load.`;
    if (asset.offScale) return `${asset.name} has ${count} ${noun}.${scale}`;
    if (priced === 1) return `${asset.name} has ${count} ${noun}. Only one of them returned a price.`;
    return `${asset.name} has ${count} ${noun}. Separate prices did not load.`;
  }
  if (asset.traded) {
    if (asset.gapPct < 0.05) return `${asset.name} has ${count} ${noun}. The ones that traded today are the same price.${stray}${scale}${volume}`;
    return `${asset.name} has ${count} ${noun}. The ones that traded today are ${gapText(asset.gapPct)} apart.${stray}${scale}${volume}`;
  }
  if (asset.gapPct < 0.05) return `${asset.name} has ${count} ${noun}, and they are the same price.${scale}${volume}`;
  return `${asset.name} has ${count} ${noun}. ${asset.dearIssuer} is ${gapText(asset.gapPct)} above ${asset.cheapIssuer}.${scale}${volume}`;
}

export function widestGap(assets: RwaGap[]): RwaGap | null {
  return assets.find((asset) => asset.gapPct != null) ?? null;
}

export function CopyBoard({ assets }: { assets: RwaGap[] }) {
  if (!assets.length) return <p className="empty">The tokenized prices did not load. Try again in a minute.</p>;

  return (
    <div className="gap-grid">
      {assets.map((asset) => {
        const near = asset.copies.filter(
          (copy) => copy.price != null && (asset.price == null || Math.abs(copy.price - asset.price) / asset.price <= 0.15),
        );
        const shown: typeof near = [];
        const seen = new Set<string>();
        for (const copy of near) {
          if (seen.has(copy.issuer)) continue;
          seen.add(copy.issuer);
          shown.push(copy);
          if (shown.length === 3) break;
        }
        const rest = asset.copies.length - shown.length;
        return (
          <Link
            key={asset.id}
            href={`/assets/${asset.id}`}
            className="card gap-card"
            data-tip={gapSentence(asset)}
          >
            <span className="token">
              <Mark src={asset.image} letter={asset.symbol || asset.name} />
              <span>
                <b>{asset.name}</b>
                <small>
                  {asset.symbol}
                  {asset.assetType ? ` · ${asset.assetType}` : ""}
                </small>
              </span>
            </span>
            <strong className={asset.gapPct != null && asset.gapPct >= 1 ? "gap-wide" : "gap-num"} data-tip="How far the traded copies sit apart. A listing with almost no volume cannot set this number.">
              {asset.gapPct == null ? "—" : gapText(asset.gapPct)}
              <small>{asset.gapPct == null ? "gap not priced" : "apart"}</small>
            </strong>
            <ul>
              {shown.map((copy) => (
                <li key={copy.coinId}>
                  <span>{copy.issuer}</span>
                  <span className="num">{formatUsd(copy.price)}</span>
                </li>
              ))}
              {!shown.length && <li><span>{asset.copies.length ? asset.copies.map((copy) => copy.issuer).slice(0, 3).join(", ") : "No copies returned"}</span></li>}
              {rest > 0 && <li><span>{rest} more on the name page</span></li>}
            </ul>
          </Link>
        );
      })}
    </div>
  );
}
