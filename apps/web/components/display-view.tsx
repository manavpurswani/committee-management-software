"use client";

import { useTranslations } from "next-intl";
import { ModeTimer } from "@/components/mode-timer";
import { SpeakingTimer } from "@/components/speaking-timer";
import { ClockOffsetContext, useServerOffset } from "@/lib/clock";
import { usePollRefresh } from "@/lib/realtime/use-poll-refresh";
import type { CommitteeDisplay, SessionMode } from "@/lib/supabase/database.types";

const MODE_LABEL_KEYS: Record<SessionMode, string> = {
  gsl: "mode_gsl",
  moderated_caucus: "mode_moderated_caucus",
  unmoderated_caucus: "mode_unmoderated_caucus",
  voting_procedure: "mode_voting_procedure",
  suspended: "mode_suspended",
  not_started: "mode_not_started",
};

export function DisplayView({ data, serverNow }: { data: CommitteeDisplay; serverNow: string }) {
  const t = useTranslations("display");
  const offset = useServerOffset(serverNow);

  // A projector needs no Realtime channel of its own: refetching every two
  // seconds is one small query and keeps this page free of any sign-in.
  usePollRefresh(2000);

  const { mode, topic } = data;
  const hasList = mode === "gsl" || mode === "moderated_caucus";
  const hasCaucusClock = mode === "moderated_caucus" || mode === "unmoderated_caucus";
  const upcoming = data.upcoming.filter((d): d is string => Boolean(d));

  return (
    <ClockOffsetContext.Provider value={offset}>
      <main className="flex min-h-screen flex-col bg-neutral-950 px-[5vw] py-[5vh] text-neutral-50">
        <header className="flex items-baseline justify-between gap-8 border-b border-neutral-800 pb-[2vh]">
          <h1 className="text-[clamp(1.5rem,3vw,3rem)] font-semibold tracking-tight">{data.name}</h1>
          {mode && mode !== "not_started" && (
            <p className="text-right text-[clamp(1rem,1.8vw,1.75rem)] text-neutral-300">
              {t(MODE_LABEL_KEYS[mode])}
              {topic ? <span className="text-neutral-400">: {topic}</span> : null}
            </p>
          )}
        </header>

        {!mode || mode === "not_started" ? (
          <p className="m-auto text-[clamp(1.5rem,3vw,3rem)] text-neutral-400">{t("notStarted")}</p>
        ) : (
          <div className="grid flex-1 items-center gap-[4vw] py-[4vh] lg:grid-cols-[2fr_1fr]">
            <section aria-label={t("nowSpeaking")} className="flex flex-col gap-[2vh]">
              {data.paused_at && (
                <p className="self-start rounded-full bg-amber-400/15 px-4 py-1 text-[clamp(1rem,1.6vw,1.5rem)] font-medium text-amber-300">
                  {t("paused")}
                </p>
              )}
              {hasList ? (
                <>
                  <p className="text-[clamp(1rem,1.6vw,1.5rem)] text-neutral-400">{t("nowSpeaking")}</p>
                  {data.speaking ? (
                    <>
                      <p className="text-[clamp(3rem,8vw,8rem)] font-semibold leading-none tracking-tight">{data.speaking}</p>
                      {data.speaking_called_at && (
                        <SpeakingTimer
                          calledAt={data.speaking_called_at}
                          speakingSeconds={data.speaking_time_seconds ?? 60}
                          pausedAt={data.paused_at}
                          className="text-[clamp(4rem,12vw,12rem)] leading-none"
                        />
                      )}
                    </>
                  ) : (
                    <p className="text-[clamp(2rem,4vw,4rem)] text-neutral-500">{t("noOneSpeaking")}</p>
                  )}
                </>
              ) : hasCaucusClock ? (
                <>
                  <p className="text-[clamp(1rem,1.6vw,1.5rem)] text-neutral-400">{t("timeLeft")}</p>
                  <ModeTimer
                    startedAt={data.mode_started_at}
                    totalSeconds={data.total_time_seconds ?? 600}
                    pausedAt={data.paused_at}
                    className="text-[clamp(5rem,16vw,16rem)] leading-none"
                  />
                </>
              ) : (
                <p className="text-[clamp(2.5rem,6vw,6rem)] font-semibold">{t(MODE_LABEL_KEYS[mode])}</p>
              )}
            </section>

            <aside className="flex flex-col gap-[3vh]">
              {mode === "moderated_caucus" && (
                <div>
                  <p className="text-[clamp(0.9rem,1.3vw,1.25rem)] text-neutral-400">{t("caucusLeft")}</p>
                  <ModeTimer
                    startedAt={data.mode_started_at}
                    totalSeconds={data.total_time_seconds ?? 600}
                    pausedAt={data.paused_at}
                    className="text-[clamp(2rem,4vw,4rem)]"
                  />
                </div>
              )}
              {hasList && (
                <div>
                  <p className="text-[clamp(0.9rem,1.3vw,1.25rem)] text-neutral-400">
                    {t("queueCount", { count: data.waiting_count })}
                  </p>
                  {upcoming.length > 0 && (
                    <ol className="mt-3 flex flex-col gap-2 text-[clamp(1.25rem,2.2vw,2.25rem)]">
                      {upcoming.map((d, i) => (
                        <li key={`${d}-${i}`} className="flex gap-4">
                          <span className="w-[1.5em] font-mono tabular-nums text-neutral-500">{i + 1}</span>
                          <span>{d}</span>
                        </li>
                      ))}
                    </ol>
                  )}
                </div>
              )}
            </aside>
          </div>
        )}
      </main>
    </ClockOffsetContext.Provider>
  );
}
