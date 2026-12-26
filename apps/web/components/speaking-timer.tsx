"use client";

import { formatClock, secondsLeft, useNow } from "@/lib/clock";

// Derived from the shared called_at timestamp and the speaking time, not a
// local countdown, so every screen in the room shows the same second.
export function SpeakingTimer({
  calledAt,
  speakingSeconds,
  pausedAt = null,
  className = "",
}: {
  calledAt: string;
  speakingSeconds: number;
  pausedAt?: string | null;
  className?: string;
}) {
  const now = useNow(!pausedAt);
  const remaining = secondsLeft(calledAt, speakingSeconds, pausedAt, now);
  const low = remaining > 0 && remaining <= 10;
  return (
    <span
      role="timer"
      className={`font-mono tabular-nums ${remaining === 0 ? "text-red-600 dark:text-red-400" : low ? "text-amber-600 dark:text-amber-400" : ""} ${className}`}
    >
      {formatClock(remaining)}
    </span>
  );
}
