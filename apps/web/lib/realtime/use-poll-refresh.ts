"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

// For views spanning many committees at once (the secretariat dashboard,
// the public display route) where subscribing to a Realtime channel per
// committee individually would be a lot of connections for what's meant
// to be a lightweight glance-at-it view. Polling every few seconds is a
// deliberate simplification, not true sub-1-second push — fine for a
// dashboard/projector, not a substitute for the per-committee Realtime
// channel used on the actual committee floor.
export function usePollRefresh(intervalMs: number) {
  const router = useRouter();

  useEffect(() => {
    const interval = setInterval(() => router.refresh(), intervalMs);
    return () => clearInterval(interval);
  }, [intervalMs, router]);
}
