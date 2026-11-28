import type { AttendanceMember } from "@/components/attendance-panel";
import { ChairQueueView, type SpeakerRow } from "@/components/chair-queue-view";
import { DelegateQueueView } from "@/components/delegate-queue-view";
import { requireCommitteeAccess } from "@/lib/auth/committee-access";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import type { Database, FeedbackAbout } from "@/lib/supabase/database.types";
import type { FloorExtrasData } from "@/components/floor-extras";
import { normalizeRules } from "@/lib/rules";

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
    // Another chair opened the console at the same moment: use the session they created.
    if (!session) {
      const { data: existing } = await supabase
        .from("sessions")
        .select("*")
        .eq("committee_id", id)
        .eq("status", "active")
        .maybeSingle();
      session = existing;
    }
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

  // ---- Topics, notes, papers, awards and feedback (the whole-conference workflow) ----
  const [conferenceRes, topicsRes, rosterRes, notesRes, submissionsRes, awardsRes, feedbackRes] = await Promise.all([
    supabase.from("conferences").select("rules, awards_published").eq("id", committee.conference_id).maybeSingle(),
    supabase.from("committee_topics").select("id, title, description").eq("committee_id", id).order("position"),
    supabase.from("committee_members").select("user_id, delegation, role").eq("committee_id", id),
    supabase.from("notes").select("*").eq("committee_id", id).order("created_at", { ascending: false }).limit(80),
    supabase.from("submissions").select("*").eq("committee_id", id).order("created_at", { ascending: false }),
    supabase.from("awards").select("*").eq("committee_id", id).order("created_at"),
    supabase.from("feedback").select("about").eq("committee_id", id).eq("from_user_id", appUserId),
  ]);
  const { data: myAttendance } = await supabase
    .from("attendance")
    .select("present_and_voting")
    .eq("committee_id", id)
    .eq("delegate_id", appUserId)
    .eq("session_date", sessionDate)
    .maybeSingle();
  const roster = (rosterRes.data ?? []).filter((m): m is typeof m & { user_id: string } => Boolean(m.user_id));
  const rosterIds = Array.from(new Set([...roster.map((m) => m.user_id), ...(submissionsRes.data ?? []).map((s) => s.submitted_by)]));
  const { data: rosterUsers } = rosterIds.length
    ? await supabase.from("users").select("id, display_name").in("id", rosterIds)
    : { data: [] as { id: string; display_name: string }[] };
  const nameOf = (userId: string | null) => (userId ? rosterUsers?.find((u) => u.id === userId)?.display_name ?? null : null);
  const labelOf = (userId: string) => {
    const m = roster.find((r) => r.user_id === userId);
    const name = nameOf(userId);
    return m?.delegation ? `${m.delegation}${name ? ` (${name})` : ""}` : name ?? "?";
  };
  const delegates = roster.filter((m) => m.role === "delegate");
  const extras: FloorExtrasData = {
    committeeId: id,
    currentUserId: appUserId,
    isChair: membership.role === "chair",
    isDelegate: membership.role === "delegate",
    myDelegation: roster.find((m) => m.user_id === appUserId)?.delegation ?? null,
    topics: topicsRes.data ?? [],
    notes: (notesRes.data ?? []).map((n) => ({ ...n, fromName: labelOf(n.from_user_id), toName: n.to_user_id ? labelOf(n.to_user_id) : null })),
    recipients: delegates.map((m) => ({ userId: m.user_id, label: labelOf(m.user_id) })).sort((a, b) => a.label.localeCompare(b.label)),
    submissions: (submissionsRes.data ?? []).map((s) => ({ ...s, authorName: nameOf(s.submitted_by) })),
    awards: awardsRes.data ?? [],
    candidates: delegates.map((m) => ({ userId: m.user_id, label: labelOf(m.user_id), delegation: m.delegation })).sort((a, b) => a.label.localeCompare(b.label)),
    awardsPublished: conferenceRes.data?.awards_published ?? false,
    feedbackGiven: (feedbackRes.data ?? []).map((f) => f.about as FeedbackAbout),
    rules: normalizeRules(conferenceRes.data?.rules),
    presentAndVoting: myAttendance?.present_and_voting ?? false,
  };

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
        extras={extras}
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
      extras={extras}
    />
  );
}
