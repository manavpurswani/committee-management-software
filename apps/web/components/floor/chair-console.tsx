"use client";

import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { useState } from "react";
import { CommitteeAnnouncements } from "@/components/committee-announcements";
import { DocumentsPanel } from "@/components/documents-panel";
import { NotesPanel } from "@/components/notes-panel";
import { RequestsPanel } from "@/components/requests-panel";
import { SubmissionsPanel } from "@/components/submissions-panel";
import { WrapUpPanel } from "@/components/wrap-up-panel";
import { ClockOffsetContext, useServerOffset } from "@/lib/clock";
import type { FloorData } from "@/lib/floor/types";
import { useFloorSync } from "@/lib/realtime/use-floor-sync";
import { FloorStage } from "./floor-stage";
import { MotionsPanel } from "./motions-panel";
import { RollCall, quorumOf } from "./roll-call";
import { SpeakersPanel } from "./speakers-panel";
import { SyncBadge } from "./sync-badge";
import { Chip, Panel } from "./ui";
import { VotePanel } from "./vote-panel";

type Tab = "motions" | "roll" | "requests" | "papers" | "notes" | "more";

/**
 * The chair's console, built for one laptop screen: speakers on the left,
 * the floor in the middle, everything else in tabs on the right. On a
 * narrow screen the columns stack in the same order.
 */
export function ChairConsole({ data }: { data: FloorData }) {
  const t = useTranslations("floor");
  const offset = useServerOffset(data.serverNow);
  const { present, status } = useFloorSync(data.committee.id, data.activeVote?.id ?? null, {
    userId: data.me.userId,
    displayName: data.me.displayName ?? "",
    role: "chair",
  });
  const coChairs = present.filter((p) => p.role === "chair" && p.userId !== data.me.userId);
  const q = quorumOf(data);
  const pendingMotions = data.motions.filter((m) => m.status === "pending").length;
  const pendingRequests = data.requests.filter((r) => r.status === "pending").length;
  const newPapers = data.extras.submissions.filter((s) => s.status === "submitted").length;
  const [tab, setTab] = useState<Tab>("motions");

  const tabs: { id: Tab; label: string; count?: number }[] = [
    { id: "motions", label: t("tab_motions"), count: pendingMotions },
    { id: "roll", label: t("tab_roll") },
    { id: "requests", label: t("tab_requests"), count: pendingRequests },
    { id: "papers", label: t("tab_papers"), count: newPapers },
    { id: "notes", label: t("tab_notes") },
    { id: "more", label: t("tab_more") },
  ];

  return (
    <ClockOffsetContext.Provider value={offset}>
      <MotionConfig reducedMotion="user">
        <div className="mx-auto flex max-w-[1600px] flex-col gap-4 px-4 py-4 lg:px-6">
          <header className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs text-neutral-500">{t("chairConsole")}</p>
              <h1 className="font-display text-2xl font-semibold leading-tight">{data.committee.name}</h1>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Chip tone={q.total === 0 ? "neutral" : q.met ? "live" : "warn"}>
                <span className="tabular">{t("quorumChip", { present: q.present, total: q.total })}</span>
              </Chip>
              {coChairs.map((c) => (
                <Chip key={c.userId}>{t("coChairOnline", { name: c.displayName || t("coChair") })}</Chip>
              ))}
              <SyncBadge status={status} />
              <Link
                href={`/committee/${data.committee.id}/display`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex min-h-9 items-center rounded-lg border border-neutral-300 px-3 text-sm font-medium hover:bg-neutral-100 dark:border-neutral-700 dark:hover:bg-white/10"
              >
                {t("roomDisplay")}
                <span className="sr-only"> {t("opensNewTab")}</span>
              </Link>
            </div>
          </header>

          {!data.session ? (
            <Panel>
              <p className="text-sm">{t("noSession")}</p>
            </Panel>
          ) : (
            <div className="grid gap-4 lg:grid-cols-[minmax(260px,1fr)_minmax(380px,1.4fr)_minmax(320px,1.2fr)]">
              <div className="order-2 lg:order-1">
                <SpeakersPanel data={data} />
              </div>
              <div className="order-1 flex flex-col gap-4 lg:order-2">
                <AnimatePresence initial={false}>
                  {data.activeVote && (
                    <motion.div key={data.activeVote.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.18, ease: "easeOut" }}>
                      <VotePanel data={data} />
                    </motion.div>
                  )}
                </AnimatePresence>
                <FloorStage data={data} />
              </div>
              <div className="order-3">
                <Panel className="p-0">
                  <div role="tablist" aria-label={t("chairTools")} className="flex gap-0.5 overflow-x-auto border-b border-neutral-200 px-1.5 pt-2 dark:border-neutral-800">
                    {tabs.map((x) => (
                      <button
                        key={x.id}
                        id={`tab-${x.id}`}
                        role="tab"
                        type="button"
                        aria-selected={tab === x.id}
                        aria-controls={`panel-${x.id}`}
                        onClick={() => setTab(x.id)}
                        className={`-mb-px inline-flex min-h-10 shrink-0 items-center gap-1.5 border-b-2 px-2 text-sm font-medium ${
                          tab === x.id ? "border-accent text-neutral-900 dark:text-neutral-100" : "border-transparent text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200"
                        }`}
                      >
                        {x.label}
                        {x.count ? <span className="tabular rounded-full bg-accent px-1.5 text-[11px] leading-4 text-accent-ink">{x.count}</span> : null}
                      </button>
                    ))}
                  </div>
                  <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`} className="flex flex-col gap-4 p-4">
                    {tab === "motions" && <MotionsPanel data={data} />}
                    {tab === "roll" && <RollCall data={data} />}
                    {tab === "requests" && <RequestsPanel committeeId={data.committee.id} currentUserId={data.me.userId} requests={data.requests} canRequest={false} isChair />}
                    {tab === "papers" && (
                      <SubmissionsPanel committeeId={data.committee.id} currentUserId={data.me.userId} submissions={data.extras.submissions} isChair canSubmit={false} myDelegation={null} />
                    )}
                    {tab === "notes" && <NotesPanel committeeId={data.committee.id} currentUserId={data.me.userId} notes={data.extras.notes} recipients={data.extras.recipients} isChair />}
                    {tab === "more" && (
                      <>
                        <CommitteeAnnouncements committeeId={data.committee.id} conferenceId={data.committee.conferenceId} announcements={data.announcements} isChair />
                        <DocumentsPanel committeeId={data.committee.id} documents={data.documents} driveConnected={data.driveConnected} isChair />
                        <WrapUpPanel
                          committeeId={data.committee.id}
                          currentUserId={data.me.userId}
                          isChair
                          awards={data.extras.awards}
                          candidates={data.extras.candidates}
                          awardsPublished={data.extras.awardsPublished}
                          feedbackGiven={data.extras.feedbackGiven}
                        />
                        <div className="flex flex-wrap gap-3 text-sm">
                          <a href={`/api/export/speaking-time?committeeId=${data.committee.id}`} className="underline underline-offset-2">
                            {t("exportSpeaking")}
                          </a>
                          <a href={`/api/export/attendance?committeeId=${data.committee.id}`} className="underline underline-offset-2">
                            {t("exportAttendance")}
                          </a>
                        </div>
                        <p className="text-xs text-neutral-500">{t("shortcutsHelp")}</p>
                      </>
                    )}
                  </div>
                </Panel>
              </div>
            </div>
          )}
        </div>
      </MotionConfig>
    </ClockOffsetContext.Provider>
  );
}
