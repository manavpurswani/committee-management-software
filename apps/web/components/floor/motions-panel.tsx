"use client";

import { useTranslations } from "next-intl";
import { useId, useState } from "react";
import { approveMotion, openVote, raiseMotion, rejectMotion, type Result } from "@/lib/floor/actions";
import type { FloorData, FloorMotion } from "@/lib/floor/types";
import { PROCEDURAL_VOTES } from "@/lib/motions";
import { rankMotions } from "@/lib/rules";
import type { MotionType } from "@/lib/supabase/database.types";
import { useFloorAction } from "./use-floor-action";
import { Button, Chip, inputClass } from "./ui";

export const POINTS: MotionType[] = ["point_of_personal_privilege", "point_of_order", "point_of_inquiry"];
export const MOTIONS: MotionType[] = [
  "open_gsl",
  "close_gsl",
  "extend_gsl",
  "moderated_caucus",
  "unmoderated_caucus",
  "introduce_draft_resolution",
  "introduce_amendment",
  "vote_on_resolution",
  "vote_on_amendment",
  "other",
];

/** One line describing a motion's details, e.g. "10 min, 60 s each: Water access". */
export function MotionDetail({ motion }: { motion: Pick<FloorMotion, "type" | "params"> }) {
  const t = useTranslations("floor");
  const p = motion.params ?? {};
  const total = typeof p.total_time_seconds === "number" ? p.total_time_seconds : null;
  const each = typeof p.speaking_time_seconds === "number" ? p.speaking_time_seconds : null;
  const topic = typeof p.topic === "string" && p.topic ? p.topic : null;
  if (motion.type !== "moderated_caucus" && motion.type !== "unmoderated_caucus") return null;
  const parts = [total ? t("minutes", { n: Math.round((total / 60) * 10) / 10 }) : null, each ? t("secondsEachShort", { n: each }) : null].filter(Boolean);
  return (
    <span className="block text-xs text-neutral-500">
      {parts.join(", ")}
      {topic ? `${parts.length ? ": " : ""}${topic}` : ""}
    </span>
  );
}

/**
 * Motions on the floor, most disruptive first (the conference's precedence
 * order). The chair can log a motion for any delegation, because most are
 * raised by placard, not by phone.
 */
export function MotionsPanel({ data }: { data: FloorData }) {
  const t = useTranslations("floor");
  const tm = useTranslations("motions");
  const { run, busy, error } = useFloorAction();
  const session = data.session!;
  const pending = rankMotions(
    data.motions.filter((m) => m.status === "pending").map((m) => ({ ...m, motion_type: m.type, created_at: m.createdAt })),
    data.rules
  );
  const decided = data.motions.filter((m) => m.status !== "pending" && m.status !== "in_vote").slice(-5).reverse();
  const voteOpen = Boolean(data.activeVote);


  return (
    <div className="flex flex-col gap-4">
      <LogMotionForm data={data} run={run} busy={busy} />
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
      {pending.length === 0 ? (
        <p className="text-sm text-neutral-500">{t("noMotions")}</p>
      ) : (
        <ol className="flex flex-col gap-2" aria-label={t("pendingMotions")}>
          {pending.map((m, i) => {
            const point = POINTS.includes(m.type);
            const votable = PROCEDURAL_VOTES.includes(m.type);
            return (
              <li key={m.id} className={`rounded-lg border p-3 ${i === 0 ? "border-accent/50 bg-accent/5" : "border-neutral-200 dark:border-neutral-800"}`}>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-medium">{tm(`type_${m.type}`)}</p>
                    <p className="text-sm text-neutral-600 dark:text-neutral-400">{m.delegation ?? t("unknownDelegation")}</p>
                    <MotionDetail motion={m} />
                  </div>
                  {i === 0 && pending.length > 1 && <Chip tone="accent">{t("first")}</Chip>}
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {votable && (
                    <Button size="sm" variant="primary" disabled={busy || voteOpen} title={voteOpen ? tm("voteOpen") : undefined} onClick={() => run(() => openVote(m.id, session.id))}>
                      {t("putToVote")}
                    </Button>
                  )}
                  <Button size="sm" disabled={busy || (voteOpen && (m.type === "vote_on_resolution" || m.type === "vote_on_amendment"))} onClick={() => run(() => approveMotion(m, session.id, data.me.userId))}>
                    {point ? t("addressed") : m.type === "vote_on_resolution" || m.type === "vote_on_amendment" ? t("beginVoting") : t("passWithoutVote")}
                  </Button>
                  <Button size="sm" variant="danger" disabled={busy} onClick={() => run(() => rejectMotion(m.id, data.me.userId))}>
                    {point ? t("dismiss") : t("outOfOrder")}
                  </Button>
                </div>
              </li>
            );
          })}
        </ol>
      )}
      {decided.length > 0 && (
        <details className="text-sm">
          <summary className="cursor-pointer text-neutral-600 dark:text-neutral-400">{t("recentMotions")}</summary>
          <ul className="mt-2 flex flex-col gap-1">
            {decided.map((m) => (
              <li key={m.id} className="flex items-center justify-between gap-2">
                <span className="min-w-0 truncate">
                  {tm(`type_${m.type}`)} · {m.delegation ?? ""}
                </span>
                <Chip tone={m.result === "passed" || m.status === "approved" ? "live" : m.result === "failed" || m.status === "rejected" ? "danger" : "neutral"}>
                  {m.result ? t(`result_${m.result}`) : tm(`status_${m.status}`)}
                  {m.tally ? <span className="tabular"> {m.tally.for}–{m.tally.against}</span> : null}
                </Chip>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

function LogMotionForm({ data, run, busy }: { data: FloorData; run: (a: () => Promise<Result>) => Promise<Result>; busy: boolean }) {
  const t = useTranslations("floor");
  const tm = useTranslations("motions");
  const id = useId();
  const [type, setType] = useState<MotionType>("moderated_caucus");
  const [delegation, setDelegation] = useState("");
  const [topic, setTopic] = useState("");
  const [total, setTotal] = useState(10);
  const [each, setEach] = useState(60);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const seat = data.delegations.find((d) => d.name.toLowerCase() === delegation.trim().toLowerCase())?.name ?? delegation.trim();
    if (!seat) return;
    const params =
      type === "moderated_caucus"
        ? { topic: topic.trim(), total_time_seconds: Math.round(total * 60), speaking_time_seconds: each }
        : type === "unmoderated_caucus"
          ? { total_time_seconds: Math.round(total * 60) }
          : null;
    const res = await run(() => raiseMotion(data.committee.id, type, params, { delegation: seat }));
    if (!res.error) {
      setDelegation("");
      setTopic("");
    }
  }

  return (
    <form onSubmit={submit} className="grid gap-2 rounded-lg bg-neutral-100/70 p-3 dark:bg-white/[0.04]" aria-label={t("logMotion")}>
      <p className="text-sm font-semibold text-neutral-700 dark:text-neutral-300">{t("logMotion")}</p>
      <div className="grid grid-cols-2 gap-2">
        <label className="flex flex-col gap-1 text-xs text-neutral-600 dark:text-neutral-400">
          {t("movedBy")}
          <input list={`${id}-seats`} value={delegation} onChange={(e) => setDelegation(e.target.value)} maxLength={120} autoComplete="off" className={inputClass} required />
          <datalist id={`${id}-seats`}>
            {data.delegations.map((d) => (
              <option key={d.name} value={d.name} />
            ))}
          </datalist>
        </label>
        <label className="flex flex-col gap-1 text-xs text-neutral-600 dark:text-neutral-400">
          {t("motionType")}
          <select value={type} onChange={(e) => setType(e.target.value as MotionType)} className={inputClass}>
            <optgroup label={tm("motionsGroup")}>
              {MOTIONS.map((m) => (
                <option key={m} value={m}>
                  {tm(`type_${m}`)}
                </option>
              ))}
            </optgroup>
            <optgroup label={tm("pointsGroup")}>
              {POINTS.map((m) => (
                <option key={m} value={m}>
                  {tm(`type_${m}`)}
                </option>
              ))}
            </optgroup>
          </select>
        </label>
      </div>
      {(type === "moderated_caucus" || type === "unmoderated_caucus") && (
        <div className="grid grid-cols-[1fr_auto_auto] gap-2">
          {type === "moderated_caucus" ? (
            <label className="flex flex-col gap-1 text-xs text-neutral-600 dark:text-neutral-400">
              {t("caucusTopicLabel")}
              <input value={topic} onChange={(e) => setTopic(e.target.value)} maxLength={200} className={inputClass} />
            </label>
          ) : (
            <span />
          )}
          <label className="flex flex-col gap-1 text-xs text-neutral-600 dark:text-neutral-400">
            {t("totalMinutes")}
            <input type="number" min={1} max={120} step={0.5} value={total} onChange={(e) => setTotal(Number(e.target.value))} className={`${inputClass} w-20 tabular`} />
          </label>
          {type === "moderated_caucus" ? (
            <label className="flex flex-col gap-1 text-xs text-neutral-600 dark:text-neutral-400">
              {t("secondsEach")}
              <input type="number" min={10} max={600} step={5} value={each} onChange={(e) => setEach(Number(e.target.value))} className={`${inputClass} w-20 tabular`} />
            </label>
          ) : (
            <span />
          )}
        </div>
      )}
      <Button type="submit" variant="primary" disabled={busy || !delegation.trim()} className="justify-self-start">
        {t("addMotion")}
      </Button>
    </form>
  );
}
