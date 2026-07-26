"use client";

import { useEffect, useState } from "react";

export function ModeTimer({
  startedAt,
  totalSeconds,
}: {
  startedAt: string;
  totalSeconds: number;
}) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const interval = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(interval);
  }, []);

  const elapsed = Math.floor((now - new Date(startedAt).getTime()) / 1000);
  const remaining = Math.max(totalSeconds - elapsed, 0);
  const minutes = Math.floor(remaining / 60);
  const seconds = remaining % 60;

  return (
    <span
      className={`font-mono text-lg tabular-nums ${remaining === 0 ? "text-red-600" : ""}`}
    >
      {minutes}:{seconds.toString().padStart(2, "0")}
    </span>
  );
}
