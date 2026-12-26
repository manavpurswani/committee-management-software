import type { FloorExtrasData } from "@/components/floor-extras";
import type { Rules } from "@/lib/rules";
import type { Database, ListType, MotionStatus, MotionType, VoteTally, VoteValue } from "@/lib/supabase/database.types";

export type Session = Database["public"]["Tables"]["sessions"]["Row"];
export type Request = Database["public"]["Tables"]["requests"]["Row"] & { delegateName: string | null };
export type FloorDocument = Database["public"]["Tables"]["documents"]["Row"] & { uploaderName: string | null };
export type Announcement = Database["public"]["Tables"]["announcements"]["Row"];

/** One entry on the current speakers list, named by delegation. */
export interface FloorSpeaker {
  id: string;
  delegation: string;
  delegateId: string | null;
  status: "waiting" | "speaking";
  listType: ListType;
  calledAt: string | null;
  /** Queue order: the chair's manual position, else when they joined (epoch seconds). */
  sortKey: number;
}

export interface FloorMotion {
  id: string;
  type: MotionType;
  delegation: string | null;
  delegateId: string | null;
  params: Record<string, unknown> | null;
  status: MotionStatus;
  createdAt: string;
  result: "passed" | "failed" | null;
  tally: VoteTally | null;
}

export interface FloorVote {
  delegation: string | null;
  delegateId: string | null;
  value: VoteValue;
}

/** A seat in the room. Comes from the country matrix and the roster. */
export interface FloorDelegation {
  name: string;
  /** Signed-in delegates holding this seat (a double delegation has two). */
  userIds: string[];
  present: boolean;
  presentAndVoting: boolean;
}

export interface FloorData {
  committee: { id: string; name: string; conferenceId: string };
  role: "chair" | "delegate";
  me: { userId: string; displayName: string | null; delegation: string | null };
  session: Session | null;
  /** Server time when the page rendered, so clocks on every device agree. */
  serverNow: string;
  speakers: FloorSpeaker[];
  motions: FloorMotion[];
  activeVote: FloorMotion | null;
  votes: FloorVote[];
  delegations: FloorDelegation[];
  sessionDate: string;
  rules: Rules;
  requests: Request[];
  documents: FloorDocument[];
  driveConnected: boolean;
  announcements: Announcement[];
  extras: FloorExtrasData;
}

export const listTypeFor = (mode: Session["mode"] | undefined): ListType | null =>
  mode === "gsl" ? "gsl" : mode === "moderated_caucus" ? "moderated_caucus" : null;
