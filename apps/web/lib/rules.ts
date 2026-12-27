// Rules of procedure, per conference (conferences.rules). Every conference
// can set its own quorum, majorities and motion precedence; anything left
// unset uses these defaults, which follow common high-school MUN practice.
import type { ConferenceRules, MotionType } from "@/lib/supabase/database.types";

/** Most disruptive first: the order a chair entertains motions in. */
export const DEFAULT_MOTION_ORDER: MotionType[] = [
  "point_of_personal_privilege",
  "point_of_order",
  "point_of_inquiry",
  "close_gsl",
  "vote_on_resolution",
  "vote_on_amendment",
  "introduce_draft_resolution",
  "introduce_amendment",
  "unmoderated_caucus",
  "moderated_caucus",
  "extend_gsl",
  "open_gsl",
  "other",
];

export interface Rules {
  quorum: number;
  simpleMajority: number;
  substantiveMajority: number;
  motionOrder: MotionType[];
  /** What a majority is a share of: delegations voting yes or no, or every delegation present. */
  majorityBase: "voting" | "present";
  /** The preset the secretariat started from, if any. */
  preset: string | null;
}

const clamp = (v: unknown, fallback: number) => (typeof v === "number" && v > 0 && v <= 1 ? v : fallback);

export function normalizeRules(raw: ConferenceRules | null | undefined): Rules {
  const order = Array.isArray(raw?.motion_order) ? raw!.motion_order.filter((m) => DEFAULT_MOTION_ORDER.includes(m)) : [];
  return {
    quorum: clamp(raw?.quorum, 0.5),
    simpleMajority: clamp(raw?.simple_majority, 0.5),
    substantiveMajority: clamp(raw?.substantive_majority, 2 / 3),
    // Anything the conference didn't rank keeps the default order, after its own list.
    motionOrder: [...order, ...DEFAULT_MOTION_ORDER.filter((m) => !order.includes(m))],
    majorityBase: raw?.majority_base === "present" ? "present" : "voting",
    preset: typeof raw?.preset === "string" ? raw.preset : null,
  };
}

/** Members needed for quorum: more than `quorum` of the committee when it's 0.5, else at least that share. */
export function quorumNeeded(total: number, rules: Rules): number {
  if (total === 0) return 0;
  return rules.quorum === 0.5 ? Math.floor(total / 2) + 1 : Math.ceil(total * rules.quorum);
}

/** Pending motions sorted by precedence, then by when they were raised. */
export function rankMotions<T extends { motion_type: string; created_at: string }>(motions: T[], rules: Rules): T[] {
  const rank = (m: T) => {
    const i = rules.motionOrder.indexOf(m.motion_type as MotionType);
    return i < 0 ? rules.motionOrder.length : i;
  };
  return [...motions].sort((a, b) => rank(a) - rank(b) || a.created_at.localeCompare(b.created_at));
}

/** Votes needed to pass: substantive votes (resolutions, amendments) use the larger majority. */
export function votesToPass(motionType: MotionType, votingMembers: number, rules: Rules): number {
  const substantive = motionType === "vote_on_resolution" || motionType === "vote_on_amendment";
  const share = substantive ? rules.substantiveMajority : rules.simpleMajority;
  return share === 0.5 ? Math.floor(votingMembers / 2) + 1 : Math.ceil(votingMembers * share);
}

export interface Tally {
  for: number;
  against: number;
  abstain: number;
  /** The number a majority is taken of. */
  base: number;
  needed: number;
  passes: boolean;
}

/**
 * Counts a vote under the conference's rules. With base "voting",
 * abstentions don't count; with base "present", every delegation present
 * counts, so abstaining works like voting no.
 */
export function tallyVote(
  motionType: MotionType,
  counts: { for: number; against: number; abstain: number },
  present: number,
  rules: Rules
): Tally {
  const voting = counts.for + counts.against;
  const base = rules.majorityBase === "present" ? Math.max(present, voting + counts.abstain) : voting;
  const needed = base === 0 ? 1 : votesToPass(motionType, base, rules);
  return { ...counts, base, needed, passes: base > 0 && counts.for >= needed };
}
