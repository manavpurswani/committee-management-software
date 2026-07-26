"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { createClient } from "@/lib/supabase/client";

// One Realtime channel per committee (Section 8) — any change to that
// committee's speakers_list or sessions rows triggers a server refetch so
// every connected client (chair or delegate) converges on the same state.
// Postgres RLS still filters what each client's own read queries can see,
// so a client in a different committee never receives this committee's
// data even though the channel name itself isn't secret.
export function useCommitteeChannel(committeeId: string, activeMotionId?: string | null) {
  const router = useRouter();

  useEffect(() => {
    const supabase = createClient();

    let channel = supabase
      .channel(`committee:${committeeId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "speakers_list", filter: `committee_id=eq.${committeeId}` },
        () => router.refresh()
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "sessions", filter: `committee_id=eq.${committeeId}` },
        () => router.refresh()
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "motions", filter: `committee_id=eq.${committeeId}` },
        () => router.refresh()
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "requests", filter: `committee_id=eq.${committeeId}` },
        () => router.refresh()
      );

    // votes has no committee_id column of its own, so it's filtered by the
    // currently-active motion instead — RLS (via a join back to motions)
    // still guarantees a client can never receive another committee's
    // votes even without this filter, but this keeps the noise down.
    if (activeMotionId) {
      channel = channel.on(
        "postgres_changes",
        { event: "*", schema: "public", table: "votes", filter: `motion_id=eq.${activeMotionId}` },
        () => router.refresh()
      );
    }

    channel.subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [committeeId, activeMotionId, router]);
}
