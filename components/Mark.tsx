"use client";

import { useState } from "react";

export function Mark({ src, letter }: { src?: string | null; letter: string }) {
  const [failed, setFailed] = useState(false);
  if (!src || failed) return <span className="avatar">{letter.slice(0, 1).toUpperCase()}</span>;
  return <img src={src} alt="" onError={() => setFailed(true)} />;
}
