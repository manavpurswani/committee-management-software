"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

export type PresenceUser = {
  userId: string;
  displayName: string;
  role: string;
};

// One Realtime channel per committee (Section 8) — any change to that
// committee's speakers_list or sessions rows triggers a server refetch so
// every connected client (chair or delegate) converges on the same state.
// Postgres RLS still filters what each client's own read queries can see,
// so a client in a different committee never receives this committee's
// data even though the channel name itself isn't secret.
//
// The same channel also carries Realtime Presence (Section 8's "who's
// active" dual-chair indicator) when `presenceUser` is supplied — each
// connected chair tracks their own identity, and every client on the
// channel gets back the live list of who's currently present.
export function useCommitteeChannel(
  committeeId: string,
  activeMotionId?: string | null,
  presenceUser?: PresenceUser | null
): PresenceUser[] {
  const router = useRouter();
  const [presentUsers, setPresentUsers] = useState<PresenceUser[]>([]);

  useEffect(() => {
    const supabase = createClient();

    let channel = supabase
      .channel(`committee:${committeeId}`, {
        config: { presence: presenceUser ? { key: presenceUser.userId } : undefined },
      })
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
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "notes", filter: `committee_id=eq.${committeeId}` },
        () => router.refresh()
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "submissions", filter: `committee_id=eq.${committeeId}` },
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

    channel.on("presence", { event: "sync" }, () => {
      const state = channel.presenceState<PresenceUser>();
      setPresentUsers(Object.values(state).flatMap((metas) => metas.map((meta) => meta)));
    });

    channel.subscribe(async (status) => {
      if (status === "SUBSCRIBED" && presenceUser) {
        await channel.track(presenceUser);
      }
    });

    return () => {
      supabase.removeChannel(channel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [committeeId, activeMotionId, presenceUser?.userId, presenceUser?.displayName, presenceUser?.role, router]);

  return presentUsers;
}
