"use client";

import { useEffect, useState } from "react";

function pad(n: number) {
  return n.toString().padStart(2, "0");
}

export function LiveAge({ createdAt, initialNow }: { createdAt: string; initialNow: string }) {
  const [now, setNow] = useState(() => new Date(initialNow).getTime());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  const age = Math.max(0, Math.floor((now - new Date(createdAt).getTime()) / 1000));
  const h = Math.floor(age / 3600);
  const m = Math.floor((age % 3600) / 60);
  const s = age % 60;
  const text = h >= 48 ? `${(age / 86400).toFixed(1)}d` : `${pad(h)}:${pad(m)}:${pad(s)}`;
  return <span className="num live-age">{text}</span>;
}
