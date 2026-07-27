"use client";

import { useTranslations } from "next-intl";
import { ModeTimer } from "@/components/mode-timer";
import { SpeakingTimer } from "@/components/speaking-timer";
import { usePollRefresh } from "@/lib/realtime/use-poll-refresh";
import type { SessionMode } from "@/lib/supabase/database.types";

const MODE_LABEL_KEYS: Record<SessionMode, string> = {
  gsl: "mode_gsl",
  moderated_caucus: "mode_moderated_caucus",
  unmoderated_caucus: "mode_unmoderated_caucus",
  voting_procedure: "mode_voting_procedure",
  suspended: "mode_suspended",
  not_started: "mode_not_started",
};

export function DisplayView({
  committeeName,
  mode,
  topic,
  modeStartedAt,
  totalTimeSeconds,
  speakingTimeSeconds,
  speakingName,
  speakingCalledAt,
  waitingCount,
}: {
  committeeName: string;
  mode: SessionMode | null;
  topic: string | null;
  modeStartedAt: string | null;
  totalTimeSeconds: number | null;
  speakingTimeSeconds: number | null;
  speakingName: string | null;
  speakingCalledAt: string | null;
  waitingCount: number;
}) {
  const t = useTranslations("display");

  // A projector view has no reason to hold a Realtime channel open just for
  // itself — polling every couple of seconds is plenty for a room display
  // and keeps this route from needing any auth/RLS story at all.
  usePollRefresh(2000);

  const isGslOrModerated = mode === "gsl" || mode === "moderated_caucus";
  const hasModeTimer = (mode === "moderated_caucus" || mode === "unmoderated_caucus") && modeStartedAt;

  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-10 bg-neutral-950 px-12 py-16 text-white">
      <h1 className="text-4xl font-semibold tracking-tight">{committeeName}</h1>

      {!mode || mode === "not_started" ? (
        <p className="text-2xl text-neutral-400">{t("notStarted")}</p>
      ) : (
        <div className="flex flex-col items-center gap-8 text-center">
          <p className="text-2xl uppercase tracking-widest text-neutral-400">
            {t(MODE_LABEL_KEYS[mode])}
            {topic ? ` — ${topic}` : ""}
          </p>

          {hasModeTimer && modeStartedAt && (
            <div className="text-7xl">
              <ModeTimer startedAt={modeStartedAt} totalSeconds={totalTimeSeconds ?? 600} />
            </div>
          )}

          {isGslOrModerated && (
            <>
              <div className="flex flex-col items-center gap-3">
                <p className="text-lg uppercase tracking-widest text-neutral-500">
                  {t("nowSpeaking")}
                </p>
                {speakingName ? (
                  <>
                    <p className="text-6xl font-semibold">{speakingName}</p>
                    {speakingCalledAt && (
                      <div className="text-7xl">
                        <SpeakingTimer
                          calledAt={speakingCalledAt}
                          speakingSeconds={speakingTimeSeconds ?? 60}
                        />
                      </div>
                    )}
                  </>
                ) : (
                  <p className="text-3xl text-neutral-500">{t("noOneSpeaking")}</p>
                )}
              </div>

              <p className="text-xl text-neutral-400">{t("queueCount", { count: waitingCount })}</p>
            </>
          )}
        </div>
      )}
    </div>
  );
}
