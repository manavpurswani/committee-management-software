"use client";

import { createClient } from "@/lib/supabase/client";
import { sessionUpdateFor } from "@/lib/motions";
import type { ListType, MotionType, VoteTally, VoteValue } from "@/lib/supabase/database.types";
import type { FloorMotion, FloorSpeaker, Session } from "./types";

/**
 * Every write the committee floor makes. Row-level security decides who may
 * do what; these only shape the request and turn failures into a short code
 * the UI can translate. Nothing here shows a raw database error.
 */
export type Result = { error: null } | { error: "duplicate" | "taken" | "denied" | "generic" };

function fail(error: { code?: string; message?: string } | null): Result {
  if (!error) return { error: null };
  if (error.code === "23505") return { error: "duplicate" };
  if (error.code === "42501") return { error: "denied" };
  return { error: "generic" };
}

const db = () => createClient();
const now = () => new Date().toISOString();

// ---------------------------------------------------------------- speakers
export async function addSpeaker(committeeId: string, session: Session, listType: ListType, delegation: string) {
  const { error } = await db().from("speakers_list").insert({
    committee_id: committeeId,
    session_id: session.id,
    list_type: listType,
    delegation: delegation.trim(),
  });
  return fail(error);
}

export async function joinList(committeeId: string, session: Session, listType: ListType, userId: string) {
  const { error } = await db().from("speakers_list").insert({
    committee_id: committeeId,
    session_id: session.id,
    list_type: listType,
    delegate_id: userId,
  });
  return fail(error);
}

export async function withdrawSpeaker(id: string) {
  const { error } = await db().from("speakers_list").update({ status: "withdrawn" }).eq("id", id);
  return fail(error);
}

/** Moves a waiting speaker one place up or down by giving it a key between its new neighbours. */
export async function moveSpeaker(waiting: FloorSpeaker[], index: number, direction: -1 | 1) {
  const target = index + direction;
  if (target < 0 || target >= waiting.length) return { error: null } as Result;
  const keys = waiting.map((s) => s.sortKey);
  let position: number;
  if (direction === -1) {
    const before = target === 0 ? keys[0] - 1 : keys[target - 1];
    position = (before + keys[target]) / 2;
  } else {
    const after = target === keys.length - 1 ? keys[target] + 1 : keys[target + 1];
    position = (keys[target] + after) / 2;
  }
  const { error } = await db().from("speakers_list").update({ position }).eq("id", waiting[index].id);
  return fail(error);
}

export async function giveFloor(entryId: string) {
  const { error } = await db().rpc("give_floor", { p_entry: entryId });
  return fail(error);
}

export async function endSpeech(entryId: string) {
  const { error } = await db().from("speakers_list").update({ status: "done", finished_at: now() }).eq("id", entryId);
  return fail(error);
}

// ----------------------------------------------------------------- session
export async function setPaused(sessionId: string, pause: boolean) {
  const { error } = await db().rpc("set_session_paused", { sess: sessionId, pause });
  return fail(error);
}

export async function setSpeakingTime(sessionId: string, seconds: number) {
  const { error } = await db().from("sessions").update({ speaking_time_seconds: seconds }).eq("id", sessionId);
  return fail(error);
}

export type ModeChange =
  | { mode: "gsl" }
  | { mode: "moderated_caucus"; topic: string; totalSeconds: number; speakingSeconds: number }
  | { mode: "unmoderated_caucus"; totalSeconds: number }
  | { mode: "suspended" }
  | { mode: "not_started" };

/** The chair sets the mode directly (chair's discretion, or after a motion passed by acclamation). */
export async function setMode(session: Session, change: ModeChange) {
  const base = { mode: change.mode, mode_started_at: now(), paused_at: null };
  const update =
    change.mode === "moderated_caucus"
      ? { ...base, topic: change.topic || null, total_time_seconds: change.totalSeconds, speaking_time_seconds: change.speakingSeconds }
      : change.mode === "unmoderated_caucus"
        ? { ...base, total_time_seconds: change.totalSeconds }
        : change.mode === "gsl"
          ? { ...base, topic: null, speaking_time_seconds: session.mode === "moderated_caucus" ? 60 : session.speaking_time_seconds ?? 60 }
          : base;
  const client = db();
  // Whoever was speaking under the old mode is done.
  await client.from("speakers_list").update({ status: "done", finished_at: now() }).eq("session_id", session.id).eq("status", "speaking");
  const { error } = await client.from("sessions").update(update).eq("id", session.id);
  return fail(error);
}

// ----------------------------------------------------------------- motions
export async function raiseMotion(committeeId: string, type: MotionType, params: Record<string, unknown> | null, who: { userId?: string; delegation?: string }) {
  const { error } = await db().from("motions").insert({
    committee_id: committeeId,
    motion_type: type,
    params,
    delegate_id: who.userId ?? null,
    delegation: who.delegation ?? null,
  });
  return fail(error);
}

export async function withdrawMotion(id: string) {
  const { error } = await db().from("motions").delete().eq("id", id);
  return fail(error);
}

/** Passed without a vote (no objection) or ruled on by the chair: it takes effect now. */
export async function approveMotion(motion: FloorMotion, sessionId: string, chairId: string) {
  const client = db();
  const isVote = motion.type === "vote_on_resolution" || motion.type === "vote_on_amendment";
  const { error } = await client
    .from("motions")
    .update({ status: isVote ? "in_vote" : "approved", resolved_at: now(), resolved_by: chairId })
    .eq("id", motion.id);
  if (error) return fail(error);
  if (isVote) return pauseForVote(sessionId);
  const update = sessionUpdateFor({ motion_type: motion.type, params: motion.params } as never);
  if (update) {
    await client.from("speakers_list").update({ status: "done", finished_at: now() }).eq("session_id", sessionId).eq("status", "speaking");
    const res = await client.from("sessions").update({ ...update, paused_at: null }).eq("id", sessionId);
    return fail(res.error);
  }
  return { error: null } as Result;
}

// Nobody speaks during a vote, so the speaker's clock and the caucus clock stop
// while it's open and pick up where they were when it closes.
async function pauseForVote(sessionId: string) {
  const { error } = await db().rpc("set_session_paused", { sess: sessionId, pause: true });
  return fail(error);
}

/** Out of order, withdrawn, or failed a vote of the chair. */
export async function rejectMotion(id: string, chairId: string) {
  const { error } = await db().from("motions").update({ status: "rejected", resolved_at: now(), resolved_by: chairId }).eq("id", id);
  return fail(error);
}

export async function openVote(id: string, sessionId: string) {
  const { error } = await db().from("motions").update({ status: "in_vote" }).eq("id", id);
  if (error) return fail(error);
  return pauseForVote(sessionId);
}

// ------------------------------------------------------------------- votes
/** A delegate votes from their own device. One vote per delegation. */
export async function castVote(motionId: string, userId: string, value: VoteValue) {
  const client = db();
  const { data: existing } = await client.from("votes").select("id").eq("motion_id", motionId).eq("delegate_id", userId).maybeSingle();
  const { error } = existing
    ? await client.from("votes").update({ value }).eq("id", existing.id)
    : await client.from("votes").insert({ motion_id: motionId, delegate_id: userId, value });
  if (error?.code === "23505") return { error: "taken" } as Result;
  return fail(error);
}

/** The chair records a delegation's vote in a roll call. */
export async function recordVote(motionId: string, delegation: string, value: VoteValue | null) {
  const client = db();
  if (value === null) {
    const { error } = await client.from("votes").delete().eq("motion_id", motionId).eq("delegation", delegation);
    return fail(error);
  }
  const { error } = await client.from("votes").upsert({ motion_id: motionId, delegation, value }, { onConflict: "motion_id,delegation" });
  return fail(error);
}

export async function closeVote(motion: FloorMotion, sessionId: string, chairId: string, tally: VoteTally, passes: boolean) {
  const client = db();
  const { error } = await client
    .from("motions")
    .update({ status: "closed", resolved_at: now(), resolved_by: chairId, result: passes ? "passed" : "failed", vote_tally: tally })
    .eq("id", motion.id);
  if (error) return fail(error);
  const substantive = motion.type === "vote_on_resolution" || motion.type === "vote_on_amendment";
  if (substantive) {
    const res = await client.from("sessions").update({ mode: "not_started", mode_started_at: now(), paused_at: null }).eq("id", sessionId);
    return fail(res.error);
  }
  if (passes) {
    const update = sessionUpdateFor({ motion_type: motion.type, params: motion.params } as never);
    if (update) {
      await client.from("speakers_list").update({ status: "done", finished_at: now() }).eq("session_id", sessionId).eq("status", "speaking");
      const res = await client.from("sessions").update({ ...update, paused_at: null }).eq("id", sessionId);
      return fail(res.error);
    }
  }
  // Nothing changed on the floor: the clocks carry on from where they stopped.
  const res = await client.rpc("set_session_paused", { sess: sessionId, pause: false });
  return fail(res.error);
}

// -------------------------------------------------------------- attendance
export type Presence = "absent" | "present" | "voting";

export async function setAttendance(committeeId: string, sessionDate: string, delegation: string, presence: Presence) {
  const { error } = await db()
    .from("attendance")
    .upsert(
      {
        committee_id: committeeId,
        session_date: sessionDate,
        delegation,
        present: presence !== "absent",
        present_and_voting: presence === "voting",
      },
      { onConflict: "committee_id,session_date,delegation" }
    );
  return fail(error);
}
