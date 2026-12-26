"use client";

import { formatClock, secondsLeft, useNow } from "@/lib/clock";

/** Time left in the current caucus. Pauses with the session clock. */
export function ModeTimer({
  startedAt,
  totalSeconds,
  pausedAt = null,
  className = "",
}: {
  startedAt: string | null;
  totalSeconds: number;
  pausedAt?: string | null;
  className?: string;
}) {
  const now = useNow(!pausedAt);
  const remaining = secondsLeft(startedAt, totalSeconds, pausedAt, now);
  return (
    <span
      role="timer"
      className={`font-mono tabular-nums ${remaining === 0 ? "text-red-600 dark:text-red-400" : ""} ${className}`}
    >
      {formatClock(remaining)}
    </span>
  );
}
