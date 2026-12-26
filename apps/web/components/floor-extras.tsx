import type { FeedbackAbout } from "@/lib/supabase/database.types";
import type { Database } from "@/lib/supabase/database.types";
import type { Rules } from "@/lib/rules";
import type { Note, NoteRecipient } from "./notes-panel";
import type { Submission } from "./submissions-panel";
import type { AwardCandidate } from "./wrap-up-panel";

export interface FloorExtrasData {
  committeeId: string;
  currentUserId: string;
  isChair: boolean;
  isDelegate: boolean;
  myDelegation: string | null;
  topics: { id: string; title: string; description: string | null }[];
  notes: Note[];
  recipients: NoteRecipient[];
  submissions: Submission[];
  awards: Database["public"]["Tables"]["awards"]["Row"][];
  candidates: AwardCandidate[];
  awardsPublished: boolean;
  feedbackGiven: FeedbackAbout[];
  rules: Rules;
  /** The current delegate is marked present-and-voting today. */
  presentAndVoting: boolean;
}
