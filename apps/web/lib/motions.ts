import type { Database, MotionType } from "@/lib/supabase/database.types";

type Motion = Database["public"]["Tables"]["motions"]["Row"];

/**
 * Motions the committee decides by a procedural vote in every common rule set
 * (UNA-USA, THIMUN, Harvard, NMUN, Modelo ONU). Points are ruled on by the
 * chair; drafts and amendments are introduced by the chair, then voted on.
 */
export const PROCEDURAL_VOTES: readonly MotionType[] = [
  "moderated_caucus",
  "unmoderated_caucus",
  "open_gsl",
  "close_gsl",
  "extend_gsl",
];

// Approving certain motions changes the committee's procedural mode. Applied when
// the chair approves a motion or when the committee passes it in a vote.
export function sessionUpdateFor(motion: Motion) {
  const now = new Date().toISOString();
  const params = (motion.params as Record<string, unknown> | null) ?? {};

  switch (motion.motion_type as MotionType) {
    case "open_gsl":
      return { mode: "gsl" as const, mode_started_at: now };
    case "close_gsl":
      return { mode: "not_started" as const, mode_started_at: now };
    case "moderated_caucus":
      return {
        mode: "moderated_caucus" as const,
        mode_started_at: now,
        topic: typeof params.topic === "string" ? params.topic : null,
        speaking_time_seconds:
          typeof params.speaking_time_seconds === "number" ? params.speaking_time_seconds : 60,
        total_time_seconds:
          typeof params.total_time_seconds === "number" ? params.total_time_seconds : 600,
      };
    case "unmoderated_caucus":
      return {
        mode: "unmoderated_caucus" as const,
        mode_started_at: now,
        total_time_seconds:
          typeof params.total_time_seconds === "number" ? params.total_time_seconds : 600,
      };
    case "vote_on_resolution":
    case "vote_on_amendment":
      return { mode: "voting_procedure" as const, mode_started_at: now };
    default:
      return null;
  }
}

