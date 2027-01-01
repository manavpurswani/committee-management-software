"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { createClient } from "@/lib/supabase/client";

export type PresenceUser = { userId: string; displayName: string; role: string };
export type SyncStatus = "connecting" | "live" | "offline";

const TABLES = ["speakers_list", "sessions", "motions", "requests", "notes", "submissions", "attendance"] as const;
/** A burst of changes (ending one speech and starting the next) becomes one refresh. */
const DEBOUNCE_MS = 120;
/** If the live connection drops (school Wi-Fi often blocks websockets), poll instead. */
const FALLBACK_POLL_MS = 8000;

/**
 * Keeps every screen in a committee on the same state. One Realtime channel
 * per committee; any change re-renders the page on the server, where RLS
 * decides what this person may see. Also carries chair presence.
 *
 * Returns who is online and whether the live connection is up, so the UI
 * can say "Reconnecting" instead of silently showing stale data.
 */
export function useFloorSync(committeeId: string, activeMotionId: string | null, presenceUser?: PresenceUser | null) {
  const router = useRouter();
  const [present, setPresent] = useState<PresenceUser[]>([]);
  const [status, setStatus] = useState<SyncStatus>("connecting");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [refreshing, startRefresh] = useTransition();
  // A change that lands while a refresh is already rendering would be lost
  // (the router drops overlapping refreshes), so remember it and go again.
  const dirty = useRef(false);
  const busy = useRef(false);

  const refresh = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      if (busy.current) {
        dirty.current = true;
        return;
      }
      busy.current = true;
      startRefresh(() => router.refresh());
    }, DEBOUNCE_MS);
  }, [router]);

  useEffect(() => {
    if (refreshing) return;
    busy.current = false;
    if (dirty.current) {
      dirty.current = false;
      refresh();
    }
  }, [refreshing, refresh]);

  useEffect(() => {
    const supabase = createClient();
    let channel: ReturnType<typeof supabase.channel> | null = null;
    let cancelled = false;

    (async () => {
      // Subscribe with this person's own token, never the public anon key:
      // Realtime checks row-level security as whoever the socket claims to be.
      const { data } = await supabase.auth.getSession();
      if (cancelled) return;
      await supabase.realtime.setAuth(data.session?.access_token ?? null);
      if (cancelled) return;

      const ch = supabase.channel(`committee:${committeeId}`, {
        // Private: only members of this committee may join, only its chairs announce presence.
        config: { private: true, presence: presenceUser ? { key: presenceUser.userId } : undefined },
      });
      for (const table of TABLES) {
        ch.on("postgres_changes", { event: "*", schema: "public", table, filter: `committee_id=eq.${committeeId}` }, refresh);
      }
      // votes has no committee_id; follow the open vote only.
      if (activeMotionId) {
        ch.on("postgres_changes", { event: "*", schema: "public", table: "votes", filter: `motion_id=eq.${activeMotionId}` }, refresh);
      }
      ch.on("presence", { event: "sync" }, () => {
        setPresent(Object.values(ch.presenceState<PresenceUser>()).flat());
      });
      ch.subscribe(async (s) => {
        if (s === "SUBSCRIBED") {
          setStatus((prev) => {
            // Catch up on anything missed while disconnected.
            if (prev === "offline") refresh();
            return "live";
          });
          if (presenceUser) await ch.track(presenceUser);
        } else if (s === "CHANNEL_ERROR" || s === "TIMED_OUT" || s === "CLOSED") {
          setStatus("offline");
        }
      });
      channel = ch;
    })();

    return () => {
      cancelled = true;
      if (timer.current) clearTimeout(timer.current);
      if (channel) supabase.removeChannel(channel);
    };
    // presenceUser is compared by its fields so a new object each render doesn't resubscribe.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [committeeId, activeMotionId, presenceUser?.userId, presenceUser?.displayName, presenceUser?.role, refresh]);

  useEffect(() => {
    if (status !== "offline") return;
    const id = setInterval(() => router.refresh(), FALLBACK_POLL_MS);
    return () => clearInterval(id);
  }, [status, router]);

  return { present, status, refresh };
}
