"use client";

import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { ModeTimer } from "@/components/mode-timer";
import { SpeakingTimer } from "@/components/speaking-timer";
import { endSpeech, giveFloor, setMode, setPaused, setSpeakingTime, type ModeChange } from "@/lib/floor/actions";
import { listTypeFor, type FloorData } from "@/lib/floor/types";
import { useFloorAction } from "./use-floor-action";
import { Button, Chip, Kbd, Panel, inputClass } from "./ui";

const SPEAKING_PRESETS = [30, 45, 60, 90, 120];

/**
 * The middle of the chair's screen: who has the floor, their clock, and the
 * controls a chair reaches for every minute. Keyboard: N next speaker,
 * E end speech, P pause or resume. Nothing here animates, because these
 * actions happen hundreds of times a day.
 */
export function FloorStage({ data }: { data: FloorData }) {
  const t = useTranslations("floor");
  const { run, busy, error } = useFloorAction();
  const session = data.session!;
  const listType = listTypeFor(session.mode);
  const speaking = data.speakers.find((s) => s.status === "speaking") ?? null;
  const next = data.speakers.find((s) => s.status === "waiting") ?? null;
  const paused = Boolean(session.paused_at);
  const caucus = session.mode === "moderated_caucus" || session.mode === "unmoderated_caucus";


  const doNext = () => next && !busy && run(() => giveFloor(next.id));
  const doEnd = () => speaking && !busy && run(() => endSpeech(speaking.id));
  const doPause = () => !busy && session.mode !== "not_started" && run(() => setPaused(session.id, !paused));

  // The key handler is registered once and always calls the latest actions.
  const actions = useRef({ next: doNext, end: doEnd, pause: doPause });
  useEffect(() => {
    actions.current = { next: doNext, end: doEnd, pause: doPause };
  });

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
      const el = e.target as HTMLElement;
      if (el.closest("input, textarea, select, [contenteditable=true]")) return;
      const key = e.key.toLowerCase();
      if (key === "n") actions.current.next();
      else if (key === "e") actions.current.end();
      else if (key === "p") actions.current.pause();
      else return;
      e.preventDefault();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div className="flex flex-col gap-4">
      <Panel className="p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Chip tone={session.mode === "not_started" || session.mode === "suspended" ? "neutral" : "accent"}>{t(`mode_${session.mode}`)}</Chip>
            {paused && <Chip tone="warn">{t("paused")}</Chip>}
          </div>
          {caucus && (
            <span className="text-sm text-neutral-600 dark:text-neutral-400">
              {t("caucusLeft")}{" "}
              <ModeTimer startedAt={session.mode_started_at} totalSeconds={session.total_time_seconds ?? 600} pausedAt={session.paused_at} className="text-base font-semibold text-neutral-900 dark:text-neutral-100" />
            </span>
          )}
        </div>
        {session.mode === "moderated_caucus" && session.topic && (
          <p className="mt-2 text-sm text-neutral-600 dark:text-neutral-400">{t("caucusTopic", { topic: session.topic })}</p>
        )}

        {listType ? (
          <div className="mt-5 flex flex-col items-center gap-1 text-center" aria-live="polite">
            <p className="text-xs font-medium uppercase tracking-wide text-neutral-500">{t("hasTheFloor")}</p>
            <p className="font-display text-4xl font-semibold leading-tight text-balance sm:text-5xl">{speaking ? speaking.delegation : t("nobody")}</p>
            {speaking?.calledAt ? (
              <SpeakingTimer calledAt={speaking.calledAt} speakingSeconds={session.speaking_time_seconds ?? 60} pausedAt={session.paused_at} className="mt-1 text-6xl font-semibold sm:text-7xl" />
            ) : (
              <span className="tabular mt-1 text-6xl font-semibold text-neutral-300 sm:text-7xl dark:text-neutral-700">
                {Math.floor((session.speaking_time_seconds ?? 60) / 60)}:{String((session.speaking_time_seconds ?? 60) % 60).padStart(2, "0")}
              </span>
            )}
            <p className="mt-1 text-sm text-neutral-500">{next ? t("upNext", { delegation: next.delegation }) : t("nobodyWaiting")}</p>
          </div>
        ) : session.mode === "unmoderated_caucus" ? (
          <div className="mt-6 flex flex-col items-center gap-2 text-center">
            <ModeTimer startedAt={session.mode_started_at} totalSeconds={session.total_time_seconds ?? 600} pausedAt={session.paused_at} className="text-7xl font-semibold" />
            <p className="text-sm text-neutral-600 dark:text-neutral-400">{t("unmodHelp")}</p>
          </div>
        ) : (
          <p className="mt-6 text-center text-sm text-neutral-600 dark:text-neutral-400">{t(`stageHelp_${session.mode}`)}</p>
        )}

        <div className="mt-5 flex flex-wrap justify-center gap-2">
          {listType && (
            <>
              <Button variant="primary" size="lg" onClick={doNext} disabled={busy || !next}>
                {t("nextSpeaker")}
                <Kbd>N</Kbd>
              </Button>
              <Button size="lg" onClick={doEnd} disabled={busy || !speaking}>
                {t("endSpeech")}
                <Kbd>E</Kbd>
              </Button>
            </>
          )}
          {session.mode !== "not_started" && (
            <Button size="lg" variant={paused ? "live" : "secondary"} onClick={doPause} disabled={busy}>
              {paused ? t("resume") : t("pause")}
              <Kbd>P</Kbd>
            </Button>
          )}
        </div>
        {error && (
          <p role="alert" className="mt-3 text-center text-sm text-danger">
            {error}
          </p>
        )}
        {listType && (
          <div className="mt-4 flex flex-wrap items-center justify-center gap-1 border-t border-neutral-200 pt-3 dark:border-neutral-800">
            <span className="mr-1 text-xs text-neutral-500">{t("speakingTime")}</span>
            {SPEAKING_PRESETS.map((sec) => (
              <Button
                key={sec}
                size="sm"
                variant={session.speaking_time_seconds === sec ? "primary" : "ghost"}
                aria-pressed={session.speaking_time_seconds === sec}
                onClick={() => run(() => setSpeakingTime(session.id, sec))}
                disabled={busy}
                className="tabular"
              >
                {sec < 60 ? `${sec}s` : `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`}
              </Button>
            ))}
          </div>
        )}
      </Panel>
      <ModeControl data={data} onChange={(c) => run(() => setMode(session, c))} busy={busy} />
    </div>
  );
}

/** Changing mode directly, for chair's discretion or a motion passed without objection. */
function ModeControl({ data, onChange, busy }: { data: FloorData; onChange: (c: ModeChange) => void; busy: boolean }) {
  const t = useTranslations("floor");
  const [open, setOpen] = useState<null | "moderated_caucus" | "unmoderated_caucus">(null);
  const [topic, setTopic] = useState("");
  const [total, setTotal] = useState(10);
  const [each, setEach] = useState(60);
  const mode = data.session!.mode;

  return (
    <Panel title={t("changeMode")}>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant={mode === "gsl" ? "primary" : "secondary"} aria-pressed={mode === "gsl"} disabled={busy || mode === "gsl"} onClick={() => onChange({ mode: "gsl" })}>
          {t("mode_gsl")}
        </Button>
        <Button size="sm" variant={mode === "moderated_caucus" ? "primary" : "secondary"} aria-expanded={open === "moderated_caucus"} onClick={() => setOpen(open === "moderated_caucus" ? null : "moderated_caucus")}>
          {t("mode_moderated_caucus")}
        </Button>
        <Button size="sm" variant={mode === "unmoderated_caucus" ? "primary" : "secondary"} aria-expanded={open === "unmoderated_caucus"} onClick={() => setOpen(open === "unmoderated_caucus" ? null : "unmoderated_caucus")}>
          {t("mode_unmoderated_caucus")}
        </Button>
        <Button size="sm" variant={mode === "suspended" ? "primary" : "ghost"} aria-pressed={mode === "suspended"} disabled={busy || mode === "suspended"} onClick={() => onChange({ mode: "suspended" })}>
          {t("suspend")}
        </Button>
      </div>
      {open && (
        <form
          className="mt-3 grid gap-2 sm:grid-cols-[1fr_auto_auto_auto] sm:items-end"
          onSubmit={(e) => {
            e.preventDefault();
            onChange(
              open === "moderated_caucus"
                ? { mode: open, topic: topic.trim(), totalSeconds: Math.round(total * 60), speakingSeconds: each }
                : { mode: open, totalSeconds: Math.round(total * 60) }
            );
            setOpen(null);
          }}
        >
          {open === "moderated_caucus" ? (
            <label className="flex flex-col gap-1 text-xs text-neutral-600 dark:text-neutral-400">
              {t("caucusTopicLabel")}
              <input value={topic} onChange={(e) => setTopic(e.target.value)} maxLength={200} className={inputClass} />
            </label>
          ) : (
            <span className="hidden sm:block" />
          )}
          <label className="flex flex-col gap-1 text-xs text-neutral-600 dark:text-neutral-400">
            {t("totalMinutes")}
            <input type="number" min={1} max={120} step={0.5} value={total} onChange={(e) => setTotal(Number(e.target.value))} className={`${inputClass} w-24 tabular`} />
          </label>
          {open === "moderated_caucus" && (
            <label className="flex flex-col gap-1 text-xs text-neutral-600 dark:text-neutral-400">
              {t("secondsEach")}
              <input type="number" min={10} max={600} step={5} value={each} onChange={(e) => setEach(Number(e.target.value))} className={`${inputClass} w-24 tabular`} />
            </label>
          )}
          <Button type="submit" variant="primary" disabled={busy || total <= 0}>
            {t("start")}
          </Button>
        </form>
      )}
    </Panel>
  );
}
