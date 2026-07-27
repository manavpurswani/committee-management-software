import type { AttendanceMember } from "@/components/attendance-panel";
import { ChairQueueView, type SpeakerRow } from "@/components/chair-queue-view";
import { DelegateQueueView } from "@/components/delegate-queue-view";
import { requireCommitteeAccess } from "@/lib/auth/committee-access";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import type { Database } from "@/lib/supabase/database.types";

type Session = Database["public"]["Tables"]["sessions"]["Row"];
type Motion = Database["public"]["Tables"]["motions"]["Row"] & {
  delegateName: string | null;
};
type Request = Database["public"]["Tables"]["requests"]["Row"] & {
  delegateName: string | null;
};
type Document = Database["public"]["Tables"]["documents"]["Row"] & {
  uploaderName: string | null;
};
type Announcement = Database["public"]["Tables"]["announcements"]["Row"];

export default async function CommitteeFloorPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { supabase, appUserId, appUserDisplayName, membership, committee } = await requireCommitteeAccess(id);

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

  // drive_links is only readable by its own chair under RLS, so checking
  // whether a link exists at all (needed by every role to decide whether
  // to show the upload form) has to go through the service-role client —
  // it's still just an existence check, never exposing the token itself.
  const { data: driveLink } = await createServiceRoleClient()
    .from("drive_links")
    .select("committee_id")
    .eq("committee_id", id)
    .maybeSingle();
  const driveConnected = Boolean(driveLink);

  const { data: documentRows } = await supabase
    .from("documents")
    .select("*")
    .eq("committee_id", id)
    .order("created_at", { ascending: false });

  const documentUploaderIds = (documentRows ?? [])
    .map((row) => row.uploaded_by)
    .filter((value): value is string => Boolean(value));

  const { data: documentUserRows } =
    documentUploaderIds.length > 0
      ? await supabase.from("users").select("id, display_name").in("id", documentUploaderIds)
      : { data: [] };

  const documents: Document[] = (documentRows ?? []).map((row) => ({
    ...row,
    uploaderName: documentUserRows?.find((u) => u.id === row.uploaded_by)?.display_name ?? null,
  }));

  const { data: announcementRows } = await supabase
    .from("announcements")
    .select("*")
    .eq("conference_id", committee.conference_id)
    .or(`committee_id.eq.${id},committee_id.is.null`)
    .order("created_at", { ascending: false });

  const announcements: Announcement[] = announcementRows ?? [];

  if (membership.role === "chair" && session) {
    return (
      <ChairQueueView
        committeeId={id}
        chairId={appUserId}
        chairDisplayName={appUserDisplayName}
        session={session}
        speakers={speakers}
        motions={motions}
        activeVoteMotion={activeVoteMotion}
        votes={voteRows ?? []}
        attendanceMembers={attendanceMembers}
        sessionDate={sessionDate}
        requests={requests}
        documents={documents}
        driveConnected={driveConnected}
        announcements={announcements}
        conferenceId={committee.conference_id}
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
      documents={documents}
      driveConnected={driveConnected}
      currentUserId={appUserId}
      canJoin={membership.role === "delegate"}
      announcements={announcements}
      conferenceId={committee.conference_id}
    />
  );
}
