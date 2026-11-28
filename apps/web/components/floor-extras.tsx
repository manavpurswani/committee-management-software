"use client";

import type { FeedbackAbout } from "@/lib/supabase/database.types";
import type { Database } from "@/lib/supabase/database.types";
import type { Rules } from "@/lib/rules";
import { NotesPanel, type Note, type NoteRecipient } from "./notes-panel";
import { SubmissionsPanel, type Submission } from "./submissions-panel";
import { WrapUpPanel, type AwardCandidate } from "./wrap-up-panel";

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

/** Topics, notes, working papers and the end-of-conference wrap-up, shared by chair and delegate views. */
export function FloorExtras({ data }: { data: FloorExtrasData }) {
  return (
    <>
      {data.topics.length > 0 && (
        <section className="rounded-lg border border-neutral-200 p-4 dark:border-neutral-800">
          <ol className="list-decimal space-y-1 pl-5 text-sm">
            {data.topics.map((topic) => (
              <li key={topic.id}>
                <span className="font-medium">{topic.title}</span>
                {topic.description && <span className="block text-neutral-500">{topic.description}</span>}
              </li>
            ))}
          </ol>
        </section>
      )}
      <SubmissionsPanel
        committeeId={data.committeeId}
        currentUserId={data.currentUserId}
        submissions={data.submissions}
        isChair={data.isChair}
        canSubmit={data.isDelegate}
        myDelegation={data.myDelegation}
      />
      <NotesPanel committeeId={data.committeeId} currentUserId={data.currentUserId} notes={data.notes} recipients={data.recipients} isChair={data.isChair} />
      <WrapUpPanel
        committeeId={data.committeeId}
        currentUserId={data.currentUserId}
        isChair={data.isChair}
        awards={data.awards}
        candidates={data.candidates}
        awardsPublished={data.awardsPublished}
        feedbackGiven={data.feedbackGiven}
      />
    </>
  );
}
