"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { AttendancePanel, type AttendanceMember } from "@/components/attendance-panel";
import { ChairPresenceIndicator } from "@/components/chair-presence-indicator";
import { CommitteeAnnouncements } from "@/components/committee-announcements";
import { DocumentsPanel } from "@/components/documents-panel";
import { ModeTimer } from "@/components/mode-timer";
import { MotionsQueue } from "@/components/motions-queue";
import { RequestsPanel } from "@/components/requests-panel";
import { SpeakingTimer } from "@/components/speaking-timer";
import { VotingPanel } from "@/components/voting-panel";
import { useCommitteeChannel } from "@/lib/realtime/use-committee-channel";
import { quorumNeeded } from "@/lib/rules";
import { FloorExtras, type FloorExtrasData } from "./floor-extras";
import { createClient } from "@/lib/supabase/client";
import type { Database } from "@/lib/supabase/database.types";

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

export type SpeakerRow = Database["public"]["Tables"]["speakers_list"]["Row"] & {
  displayName: string | null;
};

export function ChairQueueView({
  committeeId,
  chairId,
  chairDisplayName,
  session,
  speakers,
  motions,
  activeVoteMotion,
  votes,
  attendanceMembers,
  sessionDate,
  requests,
  documents,
  driveConnected,
  announcements,
  conferenceId,
  extras,
}: {
  committeeId: string;
  chairId: string;
  chairDisplayName: string | null;
  session: Session;
  speakers: SpeakerRow[];
  motions: Motion[];
  activeVoteMotion: Motion | null;
  votes: Vote[];
  attendanceMembers: AttendanceMember[];
  sessionDate: string;
  requests: Request[];
  documents: Document[];
  driveConnected: boolean;
  announcements: Announcement[];
  conferenceId: string;
  extras: FloorExtrasData;
}) {
  const t = useTranslations("queue");
  const router = useRouter();
  const [speakingSeconds, setSpeakingSeconds] = useState(session.speaking_time_seconds ?? 60);

  const presentUsers = useCommitteeChannel(committeeId, activeVoteMotion?.id ?? null, {
    userId: chairId,
    displayName: chairDisplayName ?? "",
    role: "chair",
  });
  const presentChairs = presentUsers.filter((user) => user.role === "chair");

  const waiting = speakers
    .filter((s) => s.status === "waiting")
    .sort((a, b) => new Date(a.joined_at).getTime() - new Date(b.joined_at).getTime());
  const speaking = speakers.find((s) => s.status === "speaking");
  const isModerated = session.mode === "moderated_caucus";
  const isGsl = session.mode === "gsl";

  async function callSpeaker(speakerId: string) {
    const supabase = createClient();
    const now = new Date().toISOString();

    if (speaking) {
      await supabase
        .from("speakers_list")
        .update({ status: "done", finished_at: now })
        .eq("id", speaking.id);
    }

    await supabase
      .from("speakers_list")
      .update({ status: "speaking", called_at: now })
      .eq("id", speakerId);

    router.refresh();
  }

  async function handleSaveSpeakingTime(event: React.FormEvent) {
    event.preventDefault();
    const supabase = createClient();
    await supabase
      .from("sessions")
      .update({ speaking_time_seconds: speakingSeconds })
      .eq("id", session.id);
    router.refresh();
  }

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-6 px-6 py-16">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-xl font-semibold">{t("chairTitle")}</h1>
        <ChairPresenceIndicator chairs={presentChairs} currentUserId={chairId} />
      </div>

      <a
        href={`/committee/${committeeId}/display`}
        target="_blank"
        rel="noreferrer"
        className="self-start text-sm text-neutral-500 underline"
      >
        {t("openDisplayMode")}
      </a>

      {activeVoteMotion && (
        <VotingPanel
          motion={activeVoteMotion}
          sessionId={session.id}
          votes={votes}
          isChair
          chairId={chairId}
          currentUserId={chairId}
          canVote={false}
          rules={extras.rules}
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

      {(isGsl || isModerated) && (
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

          {isGsl && (
            <button
              onClick={() => waiting[0] && callSpeaker(waiting[0].id)}
              disabled={waiting.length === 0}
              className="rounded bg-neutral-900 px-3 py-2 text-sm font-medium text-white disabled:opacity-50 dark:bg-white dark:text-neutral-900"
            >
              {t("callNextSpeaker")}
            </button>
          )}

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
                    className="flex items-center justify-between gap-3 rounded border border-neutral-200 p-3 text-sm dark:border-neutral-800"
                  >
                    <span className="flex items-center gap-3">
                      {isGsl && <span className="text-neutral-400">{index + 1}</span>}
                      <span>{speaker.displayName}</span>
                    </span>
                    {isModerated && (
                      <button
                        onClick={() => callSpeaker(speaker.id)}
                        className="rounded border border-neutral-300 px-2 py-1 text-xs dark:border-neutral-700"
                      >
                        {t("call")}
                      </button>
                    )}
                  </li>
                ))}
              </ol>
            )}
          </div>

          {isGsl && (
            <form onSubmit={handleSaveSpeakingTime} className="flex items-end gap-2">
              <label className="flex flex-col gap-1 text-sm">
                {t("speakingTimeLabel")}
                <input
                  type="number"
                  min={10}
                  value={speakingSeconds}
                  onChange={(event) => setSpeakingSeconds(Number(event.target.value))}
                  className="w-24 rounded border border-neutral-300 px-3 py-2 dark:border-neutral-700 dark:bg-neutral-900"
                />
              </label>
              <button
                type="submit"
                className="rounded border border-neutral-300 px-3 py-2 text-sm dark:border-neutral-700"
              >
                {t("save")}
              </button>
            </form>
          )}
        </>
      )}

      <MotionsQueue sessionId={session.id} chairId={chairId} motions={motions} rules={extras.rules} />

      <RequestsPanel
        committeeId={committeeId}
        currentUserId={chairId}
        requests={requests}
        canRequest={false}
        isChair
      />

      <AttendancePanel committeeId={committeeId} sessionDate={sessionDate} members={attendanceMembers} quorumNeeded={quorumNeeded(attendanceMembers.length, extras.rules)} />

      <div className="flex flex-wrap gap-3 text-sm">
        <a href={`/api/export/speaking-time?committeeId=${committeeId}`} className="text-neutral-500 underline">
          {t("exportSpeakingTime")}
        </a>
        <a href={`/api/export/attendance?committeeId=${committeeId}`} className="text-neutral-500 underline">
          {t("exportAttendance")}
        </a>
      </div>

      <DocumentsPanel
        committeeId={committeeId}
        documents={documents}
        driveConnected={driveConnected}
        isChair
      />

      <FloorExtras data={extras} />

      <CommitteeAnnouncements
        committeeId={committeeId}
        conferenceId={conferenceId}
        announcements={announcements}
        isChair
      />
    </div>
  );
}
