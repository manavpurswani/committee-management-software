import type { AttendanceMember } from "@/components/attendance-panel";
import { ChairQueueView, type SpeakerRow } from "@/components/chair-queue-view";
import { DelegateQueueView } from "@/components/delegate-queue-view";
import { requireCommitteeAccess } from "@/lib/auth/committee-access";
import type { Database } from "@/lib/supabase/database.types";

type Session = Database["public"]["Tables"]["sessions"]["Row"];
type Motion = Database["public"]["Tables"]["motions"]["Row"] & {
  delegateName: string | null;
};
type Request = Database["public"]["Tables"]["requests"]["Row"] & {
  delegateName: string | null;
};

export default async function CommitteeFloorPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { supabase, appUserId, membership } = await requireCommitteeAccess(id);

  let session: Session | null = null;

  const { data: activeSession } = await supabase
    .from("sessions")
    .select("*")
    .eq("committee_id", id)
    .eq("status", "active")
    .order("started_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  session = activeSession;

  if (!session && membership.role === "chair") {
    const { data: newSession } = await supabase
      .from("sessions")
      .insert({ committee_id: id, mode: "gsl", speaking_time_seconds: 60, status: "active" })
      .select("*")
      .single();
    session = newSession;
  }

  let speakers: SpeakerRow[] = [];

  const currentListType =
    session?.mode === "gsl" ? "gsl" : session?.mode === "moderated_caucus" ? "moderated_caucus" : null;

  if (session && currentListType) {
    const { data: speakerRows } = await supabase
      .from("speakers_list")
      .select("*")
      .eq("session_id", session.id)
      .eq("list_type", currentListType)
      .in("status", ["waiting", "speaking"]);

    const delegateIds = (speakerRows ?? [])
      .map((row) => row.delegate_id)
      .filter((value): value is string => Boolean(value));

    const { data: userRows } =
      delegateIds.length > 0
        ? await supabase.from("users").select("id, display_name").in("id", delegateIds)
        : { data: [] };

    speakers = (speakerRows ?? []).map((row) => ({
      ...row,
      displayName: userRows?.find((u) => u.id === row.delegate_id)?.display_name ?? null,
    }));
  }

  const { data: motionRows } = await supabase
    .from("motions")
    .select("*")
    .eq("committee_id", id)
    .order("created_at", { ascending: true });

  const motionDelegateIds = (motionRows ?? [])
    .map((row) => row.delegate_id)
    .filter((value): value is string => Boolean(value));

  const { data: motionUserRows } =
    motionDelegateIds.length > 0
      ? await supabase.from("users").select("id, display_name").in("id", motionDelegateIds)
      : { data: [] };

  const motions: Motion[] = (motionRows ?? []).map((row) => ({
    ...row,
    delegateName: motionUserRows?.find((u) => u.id === row.delegate_id)?.display_name ?? null,
  }));

  const activeVoteMotion = motions.find((m) => m.status === "in_vote") ?? null;

  const { data: voteRows } = activeVoteMotion
    ? await supabase.from("votes").select("*").eq("motion_id", activeVoteMotion.id)
    : { data: [] };

  const sessionDate = new Date().toISOString().slice(0, 10);

  let attendanceMembers: AttendanceMember[] = [];
  if (membership.role === "chair") {
    const { data: memberRows } = await supabase
      .from("committee_members")
      .select("user_id, delegation")
      .eq("committee_id", id)
      .eq("role", "delegate");

    const memberIds = (memberRows ?? [])
      .map((row) => row.user_id)
      .filter((value): value is string => Boolean(value));

    const [{ data: memberUserRows }, { data: attendanceRows }] = await Promise.all([
      memberIds.length > 0
        ? supabase.from("users").select("id, display_name").in("id", memberIds)
        : Promise.resolve({ data: [] }),
      memberIds.length > 0
        ? supabase
            .from("attendance")
            .select("*")
            .eq("committee_id", id)
            .eq("session_date", sessionDate)
            .in("delegate_id", memberIds)
        : Promise.resolve({ data: [] }),
    ]);

    attendanceMembers = (memberRows ?? [])
      .filter((row) => row.user_id)
      .map((row) => {
        const existing = attendanceRows?.find((a) => a.delegate_id === row.user_id);
        return {
          delegateId: row.user_id as string,
          displayName: memberUserRows?.find((u) => u.id === row.user_id)?.display_name ?? null,
          delegation: row.delegation,
          present: existing?.present ?? false,
          presentAndVoting: existing?.present_and_voting ?? false,
        };
      });
  }

  const { data: requestRows } = await supabase
    .from("requests")
    .select("*")
    .eq("committee_id", id)
    .order("created_at", { ascending: true });

  const requestDelegateIds = (requestRows ?? [])
    .map((row) => row.delegate_id)
    .filter((value): value is string => Boolean(value));

  const { data: requestUserRows } =
    requestDelegateIds.length > 0
      ? await supabase.from("users").select("id, display_name").in("id", requestDelegateIds)
      : { data: [] };

  const requests: Request[] = (requestRows ?? []).map((row) => ({
    ...row,
    delegateName: requestUserRows?.find((u) => u.id === row.delegate_id)?.display_name ?? null,
  }));

  if (membership.role === "chair" && session) {
    return (
      <ChairQueueView
        committeeId={id}
        chairId={appUserId}
        session={session}
        speakers={speakers}
        motions={motions}
        activeVoteMotion={activeVoteMotion}
        votes={voteRows ?? []}
        attendanceMembers={attendanceMembers}
        sessionDate={sessionDate}
        requests={requests}
      />
    );
  }

  return (
    <DelegateQueueView
      committeeId={id}
      session={session}
      speakers={speakers}
      motions={motions}
      activeVoteMotion={activeVoteMotion}
      votes={voteRows ?? []}
      requests={requests}
      currentUserId={appUserId}
      canJoin={membership.role === "delegate"}
    />
  );
}
