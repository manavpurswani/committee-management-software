"use client";

import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { CommitteeAnnouncements } from "@/components/committee-announcements";
import { DocumentsPanel } from "@/components/documents-panel";
import { ModeTimer } from "@/components/mode-timer";
import { NotesPanel } from "@/components/notes-panel";
import { RequestsPanel } from "@/components/requests-panel";
import { SpeakingTimer } from "@/components/speaking-timer";
import { SubmissionsPanel } from "@/components/submissions-panel";
import { WrapUpPanel } from "@/components/wrap-up-panel";
import { FirstTimeGuide } from "@/components/floor/first-time-guide";
import { ClockOffsetContext, useServerOffset } from "@/lib/clock";
import { castVote, joinList, withdrawSpeaker, type Result } from "@/lib/floor/actions";
import { listTypeFor, type FloorData } from "@/lib/floor/types";
import { useFloorSync } from "@/lib/realtime/use-floor-sync";
import type { VoteValue } from "@/lib/supabase/database.types";
import { DelegateMotions } from "./delegate-motions";
import { MotionDetail } from "./motions-panel";
import { SyncBadge } from "./sync-badge";
import { Button, Panel } from "./ui";

type Tab = "floor" | "motions" | "papers" | "notes" | "more";

/**
 * A delegate's phone. The top always says who you are and what is
 * happening; the main card shows the one thing you can do right now.
 */
export function DelegateFloor({ data }: { data: FloorData }) {
  const t = useTranslations("floor");
  const offset = useServerOffset(data.serverNow);
  const { status } = useFloorSync(data.committee.id, data.activeVote?.id ?? null);
  const [tab, setTab] = useState<Tab>("floor");
  const session = data.session;
  const pendingMine = data.motions.filter((m) => m.status === "pending" && m.delegateId === data.me.userId).length;
  const notesForMe = data.extras.notes.filter((n) => n.to_user_id === data.me.userId).length;

  const tabs: { id: Tab; label: string; badge?: number }[] = [
    { id: "floor", label: t("dtab_floor") },
    { id: "motions", label: t("dtab_motions"), badge: pendingMine },
    { id: "papers", label: t("dtab_papers") },
    { id: "notes", label: t("dtab_notes"), badge: notesForMe },
    { id: "more", label: t("dtab_more") },
  ];

  return (
    <ClockOffsetContext.Provider value={offset}>
      <MotionConfig reducedMotion="user">
        <div className="mx-auto flex min-h-[100dvh] max-w-xl flex-col">
          <header className="sticky top-0 z-10 border-b border-neutral-200 bg-[var(--background)]/95 px-4 py-3 backdrop-blur dark:border-neutral-800">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate text-xs text-neutral-500">{data.committee.name}</p>
                <h1 className="font-display text-xl font-semibold leading-tight">
                  {data.me.delegation ? t("youAre", { delegation: data.me.delegation }) : t("youAreHere")}
                </h1>
              </div>
              <SyncBadge status={status} />
            </div>
            {session && <ModeBanner data={data} onVote={tab !== "floor" ? () => setTab("floor") : undefined} />}
          </header>

          <main className="flex flex-1 flex-col gap-4 px-4 pb-28 pt-4">
            {tab === "floor" && <FloorTab data={data} />}
            {tab === "motions" && <DelegateMotions data={data} />}
            {tab === "papers" && (
              <SubmissionsPanel
                committeeId={data.committee.id}
                currentUserId={data.me.userId}
                submissions={data.extras.submissions}
                isChair={false}
                canSubmit
                myDelegation={data.me.delegation}
              />
            )}
            {tab === "notes" && (
              <NotesPanel committeeId={data.committee.id} currentUserId={data.me.userId} notes={data.extras.notes} recipients={data.extras.recipients} isChair={false} />
            )}
            {tab === "more" && <MoreTab data={data} />}
          </main>

          <nav
            aria-label={t("delegateNav")}
            className="fixed inset-x-0 bottom-0 z-10 border-t border-neutral-200 bg-[var(--background)]/95 pb-[env(safe-area-inset-bottom)] backdrop-blur dark:border-neutral-800"
          >
            <ul className="mx-auto grid max-w-xl grid-cols-5">
              {tabs.map((x) => (
                <li key={x.id}>
                  <button
                    type="button"
                    onClick={() => setTab(x.id)}
                    aria-current={tab === x.id ? "page" : undefined}
                    className={`relative flex min-h-14 w-full flex-col items-center justify-center text-xs font-medium ${tab === x.id ? "text-accent" : "text-neutral-500"}`}
                  >
                    <span aria-hidden className={`mb-1 h-1 w-6 rounded-full ${tab === x.id ? "bg-accent" : "bg-transparent"}`} />
                    {x.label}
                    {x.badge ? (
                      <span className="tabular absolute right-3 top-1.5 rounded-full bg-accent px-1.5 text-[10px] leading-4 text-accent-ink">
                        {x.badge}
                        <span className="sr-only"> {t("newItems")}</span>
                      </span>
                    ) : null}
                  </button>
                </li>
              ))}
            </ul>
          </nav>
        </div>
      </MotionConfig>
    </ClockOffsetContext.Provider>
  );
}

function ModeBanner({ data, onVote }: { data: FloorData; onVote?: () => void }) {
  const t = useTranslations("floor");
  const s = data.session!;
  const caucus = s.mode === "moderated_caucus" || s.mode === "unmoderated_caucus";
  return (
    <div className="mt-2 flex items-center justify-between gap-2 rounded-lg bg-accent/10 px-3 py-2">
      <div className="min-w-0">
        <p className="text-sm font-semibold text-accent">
          {data.activeVote ? t("mode_voting_procedure") : t(`mode_${s.mode}`)}
          {s.paused_at ? ` · ${t("paused")}` : ""}
        </p>
        <p className="text-xs text-neutral-700 dark:text-neutral-300">{data.activeVote ? t("explain_voting") : t(`explain_${s.mode}`)}</p>
      </div>
      {data.activeVote && onVote && (
        <Button variant="primary" size="sm" onClick={onVote} className="shrink-0">
          {t("goVote")}
        </Button>
      )}
      {caucus && !data.activeVote && (
        <ModeTimer startedAt={s.mode_started_at} totalSeconds={s.total_time_seconds ?? 600} pausedAt={s.paused_at} className="text-xl font-semibold" />
      )}
    </div>
  );
}

function FloorTab({ data }: { data: FloorData }) {
  const t = useTranslations("floor");
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const session = data.session;
  const listType = listTypeFor(session?.mode);
  const speaking = data.speakers.find((s) => s.status === "speaking") ?? null;
  const waiting = data.speakers.filter((s) => s.status === "waiting");
  const mine = data.speakers.find((s) => (data.me.delegation ? s.delegation === data.me.delegation : s.delegateId === data.me.userId));
  const myPlace = mine && mine.status === "waiting" ? waiting.findIndex((s) => s.id === mine.id) + 1 : 0;

  async function run(action: () => Promise<Result>) {
    setBusy(true);
    setError(null);
    const res = await action();
    setBusy(false);
    if (res.error) setError(t(`error_${res.error}`));
    router.refresh();
  }

  if (!session || session.mode === "not_started") {
    return (
      <Panel>
        <p className="font-medium">{t("waitingTitle")}</p>
        <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">{t("waitingBody")}</p>
        <FirstTimeGuide />
      </Panel>
    );
  }

  return (
    <>
      <AnimatePresence initial={false}>
        {data.activeVote && (
          <motion.div key={data.activeVote.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.18, ease: "easeOut" }}>
            <VoteCard data={data} />
          </motion.div>
        )}
      </AnimatePresence>

      {listType && (
        <Panel>
          <p className="text-xs font-medium uppercase tracking-wide text-neutral-500">{t("hasTheFloor")}</p>
          <div className="mt-1 flex items-baseline justify-between gap-3" aria-live="polite">
            <p className="font-display text-2xl font-semibold">{speaking ? speaking.delegation : t("nobody")}</p>
            {speaking?.calledAt && (
              <SpeakingTimer calledAt={speaking.calledAt} speakingSeconds={session.speaking_time_seconds ?? 60} pausedAt={session.paused_at} className="text-3xl font-semibold" />
            )}
          </div>

          <div className="mt-4 border-t border-neutral-200 pt-4 dark:border-neutral-800">
            {mine?.status === "speaking" ? (
              <p className="rounded-lg bg-live/15 px-3 py-3 text-center font-semibold text-live">{t("yourTurn")}</p>
            ) : mine ? (
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm">
                  {listType === "gsl" ? t("yourPlace", { place: myPlace }) : t("handRaised")}
                </p>
                {mine.delegateId === data.me.userId && (
                  <Button variant="danger" size="sm" disabled={busy} onClick={() => run(() => withdrawSpeaker(mine.id))}>
                    {t("withdraw")}
                  </Button>
                )}
              </div>
            ) : (
              <Button variant="primary" size="lg" className="w-full" disabled={busy} onClick={() => run(() => joinList(data.committee.id, session, listType, data.me.userId))}>
                {listType === "gsl" ? t("joinList") : t("raiseHand")}
              </Button>
            )}
            {error && (
              <p role="alert" className="mt-2 text-sm text-danger">
                {error}
              </p>
            )}
          </div>

          {waiting.length > 0 && (
            <details className="mt-3">
              <summary className="cursor-pointer text-sm text-neutral-600 dark:text-neutral-400">{t("seeList", { count: waiting.length })}</summary>
              <ol className="mt-2 flex flex-col gap-1 text-sm">
                {waiting.map((s, i) => (
                  <li key={s.id} className={`flex gap-2 ${s.id === mine?.id ? "font-semibold text-accent" : ""}`}>
                    <span className="tabular w-5 text-right text-neutral-400">{i + 1}</span>
                    {s.delegation}
                  </li>
                ))}
              </ol>
            </details>
          )}
        </Panel>
      )}

      {session.mode === "unmoderated_caucus" && (
        <Panel>
          <p className="text-sm text-neutral-700 dark:text-neutral-300">{t("unmodDelegate")}</p>
        </Panel>
      )}
      {session.mode === "suspended" && (
        <Panel>
          <p className="text-sm text-neutral-700 dark:text-neutral-300">{t("suspendedDelegate")}</p>
        </Panel>
      )}

      <RequestsPanel committeeId={data.committee.id} currentUserId={data.me.userId} requests={data.requests} canRequest isChair={false} />
    </>
  );
}

function VoteCard({ data }: { data: FloorData }) {
  const t = useTranslations("floor");
  const tm = useTranslations("motions");
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const motion = data.activeVote!;
  const substantive = motion.type === "vote_on_resolution" || motion.type === "vote_on_amendment";
  const mine = data.votes.find((v) => (data.me.delegation ? v.delegation === data.me.delegation : v.delegateId === data.me.userId));
  const recordedByOther = mine && mine.delegateId !== data.me.userId;
  const options: VoteValue[] = substantive && !data.extras.presentAndVoting ? ["for", "against", "abstain"] : ["for", "against"];

  async function vote(value: VoteValue) {
    setBusy(true);
    setError(null);
    const res = await castVote(motion.id, data.me.userId, value);
    setBusy(false);
    if (res.error) setError(t(`error_${res.error === "taken" ? "voteTaken" : res.error}`));
    router.refresh();
  }

  return (
    <Panel className="border-accent/50">
      <p className="text-xs font-medium uppercase tracking-wide text-accent">{t("voteNow")}</p>
      <p className="mt-1 font-display text-xl font-semibold">{tm(`type_${motion.type}`)}</p>
      {motion.delegation && <p className="text-sm text-neutral-600 dark:text-neutral-400">{t("movedByName", { delegation: motion.delegation })}</p>}
      <MotionDetail motion={motion} />
      <p className="mt-2 text-xs text-neutral-600 dark:text-neutral-400">{substantive ? t("voteHelpSubstantive") : t("voteHelpProcedural")}</p>
      <div className={`mt-3 grid gap-2 ${options.length === 3 ? "grid-cols-3" : "grid-cols-2"}`} role="group" aria-label={t("voteNow")}>
        {options.map((v) => (
          <Button
            key={v}
            size="lg"
            variant={mine?.value === v ? "primary" : "secondary"}
            aria-pressed={mine?.value === v}
            disabled={busy || Boolean(recordedByOther)}
            onClick={() => vote(v)}
            className="min-h-14"
          >
            {t(`vote_${v}`)}
          </Button>
        ))}
      </div>
      <p className="mt-2 text-sm" aria-live="polite">
        {recordedByOther ? t("voteRecordedForYou", { value: t(`vote_${mine!.value}`) }) : mine ? t("youVoted", { value: t(`vote_${mine.value}`) }) : t("notVotedYet")}
      </p>
      {error && (
        <p role="alert" className="mt-1 text-sm text-danger">
          {error}
        </p>
      )}
    </Panel>
  );
}

function MoreTab({ data }: { data: FloorData }) {
  const t = useTranslations("floor");
  return (
    <>
      {data.extras.topics.length > 0 && (
        <Panel title={t("topics")}>
          <ol className="list-decimal space-y-1 pl-5 text-sm">
            {data.extras.topics.map((topic) => (
              <li key={topic.id}>
                <span className="font-medium">{topic.title}</span>
                {topic.description && <span className="block text-neutral-500">{topic.description}</span>}
              </li>
            ))}
          </ol>
        </Panel>
      )}
      <CommitteeAnnouncements committeeId={data.committee.id} conferenceId={data.committee.conferenceId} announcements={data.announcements} isChair={false} />
      <DocumentsPanel committeeId={data.committee.id} documents={data.documents} driveConnected={data.driveConnected} isChair={false} />
      <FirstTimeGuide collapsible />
      {/* Feedback and awards only make sense once the committee has met. */}
      {(data.extras.awardsPublished || (data.session && data.session.mode !== "not_started")) && (
        <WrapUpPanel
          committeeId={data.committee.id}
          currentUserId={data.me.userId}
          isChair={false}
          awards={data.extras.awards}
          candidates={data.extras.candidates}
          awardsPublished={data.extras.awardsPublished}
          feedbackGiven={data.extras.feedbackGiven}
        />
      )}
    </>
  );
}
