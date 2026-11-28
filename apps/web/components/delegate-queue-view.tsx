"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { CommitteeAnnouncements } from "@/components/committee-announcements";
import { DocumentsPanel } from "@/components/documents-panel";
import { ModeTimer } from "@/components/mode-timer";
import { RaiseMotionForm } from "@/components/raise-motion-form";
import { RequestsPanel } from "@/components/requests-panel";
import { SpeakingTimer } from "@/components/speaking-timer";
import { VotingPanel } from "@/components/voting-panel";
import { useCommitteeChannel } from "@/lib/realtime/use-committee-channel";
import { FloorExtras, type FloorExtrasData } from "./floor-extras";
import { createClient } from "@/lib/supabase/client";
import type { Database } from "@/lib/supabase/database.types";
import type { SpeakerRow } from "@/components/chair-queue-view";

type Session = Database["public"]["Tables"]["sessions"]["Row"];
type Motion = Database["public"]["Tables"]["motions"]["Row"] & {
  delegateName: string | null;
};
type Vote = Database["public"]["Tables"]["votes"]["Row"];
type Request = Database["public"]["Tables"]["requests"]["Row"] & {
  delegateName: string | null;
};
type Document = Database["public"]["Tables"]["documents"]["Row"] & {
  uploaderName: string | null;
};
type Announcement = Database["public"]["Tables"]["announcements"]["Row"];

export function DelegateQueueView({
  committeeId,
  session,
  speakers,
  motions,
  activeVoteMotion,
  votes,
  requests,
  documents,
  driveConnected,
  currentUserId,
  canJoin,
  announcements,
  conferenceId,
  extras,
}: {
  committeeId: string;
  session: Session | null;
  speakers: SpeakerRow[];
  motions: Motion[];
  activeVoteMotion: Motion | null;
  votes: Vote[];
  requests: Request[];
  documents: Document[];
  driveConnected: boolean;
  currentUserId: string;
  canJoin: boolean;
  announcements: Announcement[];
  conferenceId: string;
  extras: FloorExtrasData;
}) {
  const t = useTranslations("queue");
  const router = useRouter();

  useCommitteeChannel(committeeId, activeVoteMotion?.id ?? null);

  const waiting = speakers
    .filter((s) => s.status === "waiting")
    .sort((a, b) => new Date(a.joined_at).getTime() - new Date(b.joined_at).getTime());
  const speaking = speakers.find((s) => s.status === "speaking");
  const myEntry = speakers.find(
    (s) => s.delegate_id === currentUserId && (s.status === "waiting" || s.status === "speaking")
  );
  const myPosition = myEntry ? waiting.findIndex((s) => s.id === myEntry.id) + 1 : 0;
  const isModerated = session?.mode === "moderated_caucus";
  const isGsl = session?.mode === "gsl";
  const listType = isGsl ? "gsl" : isModerated ? "moderated_caucus" : null;

  async function handleJoin() {
    if (!session || !listType) return;
    const supabase = createClient();
    await supabase.from("speakers_list").insert({
      committee_id: committeeId,
      session_id: session.id,
      delegate_id: currentUserId,
      list_type: listType,
    });
    router.refresh();
  }

  async function handleWithdraw() {
    if (!myEntry) return;
    const supabase = createClient();
    await supabase
      .from("speakers_list")
      .update({ status: "withdrawn" })
      .eq("id", myEntry.id);
    router.refresh();
  }

  if (!session) {
    return (
      <div className="mx-auto flex max-w-md flex-col gap-2 px-6 py-24 text-center">
        <p className="font-medium">{t("waitingForChairTitle")}</p>
        <p className="text-sm text-neutral-600 dark:text-neutral-400">
          {t("waitingForChairBody")}
        </p>
      </div>
    );
  }

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-6 px-6 py-16">
      <h1 className="text-xl font-semibold">{t("delegateTitle")}</h1>

      {activeVoteMotion && (
        <VotingPanel
          motion={activeVoteMotion}
          sessionId={session.id}
          votes={votes}
          isChair={false}
          currentUserId={currentUserId}
          canVote={canJoin}
          rules={extras.rules}
          canAbstain={!extras.presentAndVoting}
        />
      )}

      {isModerated && (
        <div className="rounded border border-neutral-200 p-4 dark:border-neutral-800">
          <p className="text-sm text-neutral-500">
            {t("moderatedCaucusLabel")}
            {session.topic ? ` · ${session.topic}` : ""}
          </p>
          <ModeTimer
            startedAt={session.mode_started_at}
            totalSeconds={session.total_time_seconds ?? 600}
          />
        </div>
      )}

      {session.mode === "unmoderated_caucus" && (
        <div className="rounded border border-neutral-200 p-4 dark:border-neutral-800">
          <p className="text-sm text-neutral-500">{t("unmoderatedCaucusLabel")}</p>
          <ModeTimer
            startedAt={session.mode_started_at}
            totalSeconds={session.total_time_seconds ?? 600}
          />
        </div>
      )}

      {listType && (
        <>
          <div className="rounded border border-neutral-200 p-4 dark:border-neutral-800">
            <h2 className="mb-2 text-sm font-semibold uppercase text-neutral-500">
              {t("nowSpeaking")}
            </h2>
            {speaking ? (
              <div className="flex items-center justify-between">
                <span className="font-medium">{speaking.displayName}</span>
                {speaking.called_at && (
                  <SpeakingTimer
                    calledAt={speaking.called_at}
                    speakingSeconds={session.speaking_time_seconds ?? 60}
                  />
                )}
              </div>
            ) : (
              <p className="text-sm text-neutral-500">{t("noOneSpeaking")}</p>
            )}
          </div>

          {myEntry?.status === "speaking" ? (
            <p className="rounded border border-green-300 bg-green-50 px-3 py-2 text-sm text-green-800 dark:border-green-900 dark:bg-green-950 dark:text-green-300">
              {t("yourTurn")}
            </p>
          ) : myEntry?.status === "waiting" ? (
            <div className="flex items-center justify-between rounded border border-neutral-200 p-3 dark:border-neutral-800">
              <p className="text-sm">
                {isGsl ? t("yourPosition", { position: myPosition }) : t("yourHandRaised")}
              </p>
              <button onClick={handleWithdraw} className="text-sm text-red-600">
                {t("withdraw")}
              </button>
            </div>
          ) : canJoin ? (
            <button
              onClick={handleJoin}
              className="rounded bg-neutral-900 px-3 py-2 text-sm font-medium text-white dark:bg-white dark:text-neutral-900"
            >
              {isGsl ? t("joinQueue") : t("raiseHand")}
            </button>
          ) : null}

          <div>
            <h2 className="mb-2 text-sm font-semibold uppercase text-neutral-500">
              {t("queueTitle", { count: waiting.length })}
            </h2>
            {waiting.length === 0 ? (
              <p className="text-sm text-neutral-500">{t("queueEmpty")}</p>
            ) : (
              <ol className="flex flex-col gap-2">
                {waiting.map((speaker, index) => (
                  <li
                    key={speaker.id}
                    className="flex items-center gap-3 rounded border border-neutral-200 p-3 text-sm dark:border-neutral-800"
                  >
                    {isGsl && <span className="text-neutral-400">{index + 1}</span>}
                    <span>{speaker.displayName}</span>
                  </li>
                ))}
              </ol>
            )}
          </div>
        </>
      )}

      {canJoin && (
        <RaiseMotionForm
          committeeId={committeeId}
          delegateId={currentUserId}
          myMotions={motions.filter((m) => m.delegate_id === currentUserId)}
        />
      )}

      <RequestsPanel
        committeeId={committeeId}
        currentUserId={currentUserId}
        requests={requests}
        canRequest={canJoin}
        isChair={false}
      />

      <DocumentsPanel
        committeeId={committeeId}
        documents={documents}
        driveConnected={driveConnected}
        isChair={false}
      />

      <FloorExtras data={extras} />

      <CommitteeAnnouncements
        committeeId={committeeId}
        conferenceId={conferenceId}
        announcements={announcements}
        isChair={false}
      />
    </div>
  );
}
