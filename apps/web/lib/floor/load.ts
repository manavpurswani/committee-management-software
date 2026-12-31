import "server-only";
import type { FloorExtrasData } from "@/components/floor-extras";
import { requireCommitteeAccess } from "@/lib/auth/committee-access";
import { todayIn } from "@/lib/today";
import { normalizeRules } from "@/lib/rules";
import type { FeedbackAbout, MotionType, VoteTally } from "@/lib/supabase/database.types";
import { listTypeFor, type FloorData, type FloorDelegation, type FloorMotion, type Session } from "./types";

const epoch = (iso: string) => new Date(iso).getTime() / 1000;

/**
 * Everything the committee floor shows, for chairs and delegates alike.
 * Realtime changes re-run this on every open screen, so the queries run in
 * two parallel waves instead of one after another.
 */
export async function loadFloor(committeeId: string): Promise<FloorData> {
  const { supabase, appUserId, appUserDisplayName, membership, committee } = await requireCommitteeAccess(committeeId);
  const isChair = membership.role === "chair";

  // ---- Wave 1: everything that doesn't depend on the session.
  const [sessionRes, motionsRes, rosterRes, matrixRes, requestsRes, driveRes, documentsRes, announcementsRes, conferenceRes, topicsRes, notesRes, submissionsRes, awardsRes, feedbackRes] =
    await Promise.all([
      supabase.from("sessions").select("*").eq("committee_id", committeeId).eq("status", "active").order("started_at", { ascending: false }).limit(1).maybeSingle(),
      supabase.from("motions").select("*").eq("committee_id", committeeId).order("created_at", { ascending: false }).limit(60),
      supabase.from("committee_members").select("user_id, delegation, role").eq("committee_id", committeeId),
      supabase.from("delegations").select("name").eq("committee_id", committeeId).order("name"),
      supabase.from("requests").select("*").eq("committee_id", committeeId).order("created_at", { ascending: true }),
      supabase.rpc("committee_has_drive", { comm_id: committeeId }),
      supabase.from("documents").select("*").eq("committee_id", committeeId).order("created_at", { ascending: false }),
      supabase.from("announcements").select("*").eq("conference_id", committee.conference_id).or(`committee_id.eq.${committeeId},committee_id.is.null`).order("created_at", { ascending: false }),
      supabase.from("conferences").select("rules, awards_published, timezone").eq("id", committee.conference_id).maybeSingle(),
      supabase.from("committee_topics").select("id, title, description").eq("committee_id", committeeId).order("position"),
      supabase.from("notes").select("*").eq("committee_id", committeeId).order("created_at", { ascending: false }).limit(80),
      supabase.from("submissions").select("*").eq("committee_id", committeeId).order("created_at", { ascending: false }),
      supabase.from("awards").select("*").eq("committee_id", committeeId).order("created_at"),
      supabase.from("feedback").select("about").eq("committee_id", committeeId).eq("from_user_id", appUserId),
    ]);

  let session: Session | null = sessionRes.data;
  if (!session && isChair) {
    const { data: created } = await supabase
      .from("sessions")
      .insert({ committee_id: committeeId, mode: "not_started", speaking_time_seconds: 60, status: "active" })
      .select("*")
      .single();
    session = created;
    // Another chair opened the console at the same moment: use theirs.
    if (!session) {
      const { data: existing } = await supabase.from("sessions").select("*").eq("committee_id", committeeId).eq("status", "active").limit(1).maybeSingle();
      session = existing;
    }
  }

  const roster = (rosterRes.data ?? []).filter((m): m is typeof m & { user_id: string } => Boolean(m.user_id));
  const seatOf = (userId: string | null) => (userId ? roster.find((m) => m.user_id === userId)?.delegation ?? null : null);

  const motionRows = motionsRes.data ?? [];
  const activeVoteRow = motionRows.find((m) => m.status === "in_vote") ?? null;
  const listType = listTypeFor(session?.mode);

  // ---- Wave 2: rows that hang off the session or the open vote, plus names.
  const nameIds = Array.from(
    new Set([
      ...roster.map((m) => m.user_id),
      ...(submissionsRes.data ?? []).map((s) => s.submitted_by),
      ...(documentsRes.data ?? []).map((d) => d.uploaded_by).filter((v): v is string => Boolean(v)),
      ...(requestsRes.data ?? []).map((r) => r.delegate_id).filter((v): v is string => Boolean(v)),
    ])
  );
  // Attendance is kept per day, and the day is the conference's, not the server's.
  const sessionDate = todayIn(conferenceRes.data?.timezone ?? "UTC");
  const [speakersRes, votesRes, usersRes, attendanceRes] = await Promise.all([
    session && listType
      ? supabase.from("speakers_list").select("*").eq("session_id", session.id).eq("list_type", listType).in("status", ["waiting", "speaking"])
      : Promise.resolve({ data: [] as never[] }),
    activeVoteRow ? supabase.from("votes").select("delegate_id, delegation, value").eq("motion_id", activeVoteRow.id) : Promise.resolve({ data: [] as never[] }),
    nameIds.length ? supabase.from("users").select("id, display_name").in("id", nameIds) : Promise.resolve({ data: [] as { id: string; display_name: string }[] }),
    supabase.from("attendance").select("delegate_id, delegation, present, present_and_voting").eq("committee_id", committeeId).eq("session_date", sessionDate),
  ]);

  const nameOf = (userId: string | null) => (userId ? usersRes.data?.find((u) => u.id === userId)?.display_name ?? null : null);
  const labelOf = (userId: string) => {
    const seat = seatOf(userId);
    const name = nameOf(userId);
    return seat ? `${seat}${name ? ` (${name})` : ""}` : name ?? "?";
  };

  // Seats: the country matrix, plus any roster delegation not in it.
  const seatNames = Array.from(
    new Set([
      ...(matrixRes.data ?? []).map((d) => d.name),
      ...roster.filter((m) => m.role === "delegate" && m.delegation).map((m) => m.delegation as string),
    ])
  ).sort((a, b) => a.localeCompare(b));
  const attendance = attendanceRes.data ?? [];
  const delegations: FloorDelegation[] = seatNames.map((name) => {
    const userIds = roster.filter((m) => m.role === "delegate" && m.delegation === name).map((m) => m.user_id);
    const row = attendance.find((a) => a.delegation === name) ?? attendance.find((a) => a.delegate_id && userIds.includes(a.delegate_id));
    return { name, userIds, present: row?.present ?? false, presentAndVoting: row?.present_and_voting ?? false };
  });

  const toMotion = (m: (typeof motionRows)[number]): FloorMotion => ({
    id: m.id,
    type: m.motion_type as MotionType,
    delegation: m.delegation ?? seatOf(m.delegate_id) ?? nameOf(m.delegate_id),
    delegateId: m.delegate_id,
    params: m.params,
    status: m.status,
    createdAt: m.created_at,
    result: m.result,
    tally: m.vote_tally as VoteTally | null,
  });

  const delegateRoster = roster.filter((m) => m.role === "delegate");
  const extras: FloorExtrasData = {
    committeeId,
    currentUserId: appUserId,
    isChair,
    isDelegate: membership.role === "delegate",
    myDelegation: membership.delegation ?? null,
    topics: topicsRes.data ?? [],
    notes: (notesRes.data ?? []).map((n) => ({ ...n, fromName: labelOf(n.from_user_id), toName: n.to_user_id ? labelOf(n.to_user_id) : null })),
    recipients: delegateRoster.map((m) => ({ userId: m.user_id, label: labelOf(m.user_id) })).sort((a, b) => a.label.localeCompare(b.label)),
    submissions: (submissionsRes.data ?? []).map((s) => ({ ...s, authorName: nameOf(s.submitted_by) })),
    awards: awardsRes.data ?? [],
    candidates: delegateRoster.map((m) => ({ userId: m.user_id, label: labelOf(m.user_id), delegation: m.delegation })).sort((a, b) => a.label.localeCompare(b.label)),
    awardsPublished: conferenceRes.data?.awards_published ?? false,
    feedbackGiven: (feedbackRes.data ?? []).map((f) => f.about as FeedbackAbout),
    rules: normalizeRules(conferenceRes.data?.rules),
    presentAndVoting: delegations.find((d) => d.name === membership.delegation)?.presentAndVoting ?? false,
  };

  return {
    committee: { id: committeeId, name: committee.name, conferenceId: committee.conference_id },
    role: isChair ? "chair" : "delegate",
    me: { userId: appUserId, displayName: appUserDisplayName, delegation: membership.delegation ?? null },
    session,
    serverNow: new Date().toISOString(),
    speakers: (speakersRes.data ?? [])
      .map((s) => ({
        id: s.id,
        delegation: s.delegation ?? seatOf(s.delegate_id) ?? nameOf(s.delegate_id) ?? "?",
        delegateId: s.delegate_id,
        status: s.status as "waiting" | "speaking",
        listType: s.list_type,
        calledAt: s.called_at,
        sortKey: s.position ?? epoch(s.joined_at),
      }))
      .sort((a, b) => a.sortKey - b.sortKey),
    motions: motionRows.map(toMotion).reverse(),
    activeVote: activeVoteRow ? toMotion(activeVoteRow) : null,
    votes: (votesRes.data ?? []).map((v) => ({ delegation: v.delegation ?? seatOf(v.delegate_id), delegateId: v.delegate_id, value: v.value })),
    delegations,
    sessionDate,
    rules: extras.rules,
    requests: (requestsRes.data ?? []).map((r) => ({ ...r, delegateName: seatOf(r.delegate_id) ?? nameOf(r.delegate_id) })),
    documents: (documentsRes.data ?? []).map((d) => ({ ...d, uploaderName: nameOf(d.uploaded_by) })),
    driveConnected: Boolean(driveRes.data),
    announcements: announcementsRes.data ?? [],
    extras,
  };
}
