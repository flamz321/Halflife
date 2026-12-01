"use client";

import { useEffect, useState } from "react";

type Props = {
  seconds: number | null;
  tone: "life" | "exit";
  kicker: string;
  caption: string;
  since?: string;
};

function split(total: number) {
  const s = Math.max(0, Math.floor(total));
  const days = Math.floor(s / 86400);
  return {
    days,
    h: Math.floor((s % 86400) / 3600),
    m: Math.floor((s % 3600) / 60),
    sec: s % 60,
  };
}

function pad(n: number) {
  return n.toString().padStart(2, "0");
}

function Group({ value, unit }: { value: string; unit: string }) {
  return (
    <span className="digit-group">
      <span className="digit">{value}</span>
      <span className="digit-unit">{unit}</span>
    </span>
  );
}

export function ClockFace({ seconds, tone, kicker, caption, since }: Props) {
  const [now, setNow] = useState<number | null>(null);

  useEffect(() => {
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const lit = now == null || Math.floor(now / 1000) % 2 === 0;
  const parts = seconds == null ? null : split(seconds);
  const readingAge =
    since && now != null ? Math.max(0, (now - new Date(since).getTime()) / 1000) : null;
  const age = readingAge == null ? null : split(readingAge);

  return (
    <div className={`digital ${tone}`}>
      <p className="clock-kicker" data-tip={caption}>
        {kicker}
      </p>
      <div className="digit-row" role="timer" aria-label={caption} data-tip={caption}>
        {parts == null ? (
          <span className="digit dim">--:--:--</span>
        ) : (
          <>
            {parts.days > 0 && (
              <>
                <Group value={String(parts.days)} unit="days" />
                <span className={lit ? "colon on" : "colon"} aria-hidden>
                  :
                </span>
              </>
            )}
            <Group value={pad(parts.h)} unit="hr" />
            <span className={lit ? "colon on" : "colon"} aria-hidden>
              :
            </span>
            <Group value={pad(parts.m)} unit="min" />
            <span className={lit ? "colon on" : "colon"} aria-hidden>
              :
            </span>
            <Group value={pad(parts.sec)} unit="sec" />
          </>
        )}
      </div>
      <p className="clock-caption">{caption}</p>
      {age && (
        <p className="reading-age" data-tip="How long ago this reading was fetched. The big numbers stay the measurement. They do not count up.">
          Updated {pad(age.h)}:{pad(age.m)}:{pad(age.sec)} ago
        </p>
      )}
    </div>
  );
}
