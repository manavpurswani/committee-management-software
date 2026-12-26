"use client";

import { createContext, useContext, useEffect, useState } from "react";

/**
 * Every timer in a committee is derived from timestamps the server wrote
 * (when the mode started, when the speaker was called), so all screens agree.
 * A phone whose clock is a minute off would still show the wrong time, so
 * the page sends the server's "now" and each client corrects by the offset.
 */
export const ClockOffsetContext = createContext(0);

export function useServerOffset(serverNow: string | undefined) {
  const [offset, setOffset] = useState(0);
  useEffect(() => {
    if (!serverNow) return;
    // Render-to-hydration latency is a few hundred ms at most; ignore offsets smaller than that.
    const diff = new Date(serverNow).getTime() - Date.now();
    // Runs once per server timestamp; the clock offset can only be measured after hydration.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setOffset(Math.abs(diff) > 1500 ? diff : 0);
  }, [serverNow]);
  return offset;
}

/** Ticks once a second (aligned to the second) and returns the corrected now in ms. */
export function useNow(active = true) {
  const offset = useContext(ClockOffsetContext);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    let interval: ReturnType<typeof setInterval> | undefined;
    const timeout = setTimeout(() => {
      setNow(Date.now());
      interval = setInterval(() => setNow(Date.now()), 1000);
    }, 1000 - (Date.now() % 1000));
    return () => {
      clearTimeout(timeout);
      if (interval) clearInterval(interval);
    };
  }, [active]);
  return now + offset;
}

/** Seconds left on a clock that started at `startedAt`, frozen while `pausedAt` is set. */
export function secondsLeft(startedAt: string | null, totalSeconds: number, pausedAt: string | null, now: number) {
  if (!startedAt) return totalSeconds;
  const end = pausedAt ? new Date(pausedAt).getTime() : now;
  const elapsed = Math.floor((end - new Date(startedAt).getTime()) / 1000);
  return Math.max(totalSeconds - Math.max(elapsed, 0), 0);
}

export function formatClock(seconds: number) {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}
