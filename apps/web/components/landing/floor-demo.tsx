"use client";

import { AnimatePresence, motion, useInView } from "framer-motion";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { formatClock } from "@/lib/clock";
import { useDemoStill } from "./motion-pref";

// The chair console and a delegate's phone, as they behave in the app: the
// chair moves to the next speaker, the list moves up, and Chile's phone counts
// down to its turn. Same panels, chips and numbers as the real screens.
const QUEUE = ["Argentina", "Canada", "Chile", "Kenya", "Norway", "Japan"];
const ME = "Chile";
type Frame = { speaker: number; left: number; pressing: boolean };

// One speech each: a few ticks, then the chair presses Next speaker.
const FRAMES: Frame[] = [
  ...[37, 36, 35, 34].map((left) => ({ speaker: 0, left, pressing: false })),
  { speaker: 0, left: 33, pressing: true },
  ...[60, 59, 58, 57].map((left) => ({ speaker: 1, left, pressing: false })),
  { speaker: 1, left: 56, pressing: true },
  // The payoff: Chile has the floor. Held longest.
  ...[60, 59, 58, 57, 56, 55].map((left) => ({ speaker: 2, left, pressing: false })),
];
const LAST = FRAMES.length - 1;
const TABS = ["tabFloor", "tabMotions", "tabPapers", "tabNotes"] as const;
const ease = [0.16, 1, 0.3, 1] as const;

export function FloorDemo() {
  const t = useTranslations("landing");
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { amount: 0.3 });
  const still = useDemoStill();
  const [i, setI] = useState(0);
  const f = still ? FRAMES[LAST] : FRAMES[i];

  useEffect(() => {
    if (still || !inView) return;
    const id = setTimeout(() => setI((n) => (n + 1) % FRAMES.length), i === LAST ? 2500 : 1000);
    return () => clearTimeout(id);
  }, [i, inView, still]);

  const speaking = QUEUE[f.speaker];
  const waiting = QUEUE.slice(f.speaker + 1, f.speaker + 5);
  const place = QUEUE.indexOf(ME) - f.speaker;

  return (
    <div ref={ref} className="relative grid gap-4 sm:grid-cols-[1fr_15rem] lg:grid-cols-[1fr_17rem]" aria-label={t("demoLabel")} role="img">
      {/* Chair console */}
      <div className="rounded-2xl border border-neutral-200 bg-white p-4 shadow-sm dark:border-neutral-800 dark:bg-white/[0.04]">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs text-neutral-600 dark:text-neutral-400">{t("demoConsole")}</p>
            <p className="font-display text-lg font-semibold text-neutral-900 dark:text-neutral-100">General Assembly</p>
          </div>
          <span className="tabular rounded-full bg-live/10 px-2 py-0.5 text-xs text-green-800 dark:bg-live/15 dark:text-live">14/16</span>
        </div>
        <div className="mt-4 grid gap-4 sm:grid-cols-[1fr_1.1fr] lg:grid-cols-[1fr_1.4fr]">
          <div className="hidden sm:block">
            <p className="mb-2 flex justify-between text-xs font-semibold text-neutral-700 dark:text-neutral-300">
              {t("demoList")} <span className="tabular font-normal text-neutral-600 dark:text-neutral-400">{t("demoWaiting", { count: waiting.length })}</span>
            </p>
            <ol className="h-44 overflow-hidden">
              <AnimatePresence initial={false} mode="popLayout">
                {waiting.map((name, n) => (
                  <motion.li
                    key={name}
                    layout
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -12 }}
                    transition={{ duration: 0.25, ease }}
                    className={`flex h-11 items-center gap-2 border-b border-neutral-200 text-sm dark:border-neutral-800 ${name === ME ? "font-semibold text-accent" : "text-neutral-800 dark:text-neutral-200"}`}
                  >
                    <span className="tabular w-4 text-right text-xs text-neutral-600 dark:text-neutral-400">{n + 1}</span>
                    {name}
                  </motion.li>
                ))}
              </AnimatePresence>
            </ol>
          </div>
          <div className="flex flex-col items-center justify-center rounded-xl bg-neutral-100 px-3 py-4 text-center dark:bg-white/5">
            <span className="rounded-full bg-white px-2 py-0.5 text-xs text-accent dark:bg-accent/15">{t("demoGsl")}</span>
            <p className="mt-2 text-xs font-medium uppercase tracking-wide text-neutral-600 dark:text-neutral-400">{t("demoFloor")}</p>
            <div className="relative h-9 w-full overflow-hidden">
              <AnimatePresence initial={false}>
                <motion.p
                  key={speaking}
                  initial={{ y: 28 }}
                  animate={{ y: 0 }}
                  exit={{ y: -28, opacity: 0 }}
                  transition={{ duration: 0.25, ease }}
                  className="absolute inset-0 font-display text-2xl font-semibold text-neutral-900 dark:text-neutral-100"
                >
                  {speaking}
                </motion.p>
              </AnimatePresence>
            </div>
            <p className="tabular text-4xl font-semibold text-neutral-900 dark:text-neutral-100">{formatClock(f.left)}</p>
            <motion.span
              animate={{ scale: f.pressing ? 0.95 : 1 }}
              transition={{ duration: 0.12, ease }}
              className={`mt-3 inline-flex min-h-9 items-center gap-1.5 rounded-lg px-3 text-sm font-medium ${f.pressing ? "bg-accent/80 text-accent-ink" : "bg-accent text-accent-ink"}`}
            >
              {t("demoNext")} <span className="rounded border border-current px-1 text-xs opacity-70">N</span>
            </motion.span>
          </div>
        </div>
      </div>

      {/* Chile's phone */}
      <div className="mx-auto flex w-60 flex-col lg:w-auto rounded-[2rem] border border-neutral-300 bg-[var(--background)] p-3 shadow-sm dark:border-neutral-700 sm:mx-0">
        <p className="px-1 text-xs text-neutral-600 dark:text-neutral-400">General Assembly</p>
        <p className="px-1 font-display text-lg font-semibold text-neutral-900 dark:text-neutral-100">{t("demoYouAre", { country: ME })}</p>
        <div className="mt-3 rounded-xl border border-neutral-200 bg-white p-3 dark:border-neutral-800 dark:bg-white/[0.04]">
          <p className="text-xs font-medium uppercase tracking-wide text-neutral-600 dark:text-neutral-400">{t("demoFloor")}</p>
          <div className="flex items-baseline justify-between">
            <p className="font-display text-base font-semibold text-neutral-900 dark:text-neutral-100">{speaking}</p>
            <p className="tabular text-lg font-semibold text-neutral-900 dark:text-neutral-100">{formatClock(f.left)}</p>
          </div>
          <div className="mt-2 h-12">
            {place === 0 ? (
              <motion.p
                key="go"
                initial={{ scale: 0.96 }}
                animate={{ scale: 1 }}
                transition={{ duration: 0.2, ease }}
                className="flex h-full items-center justify-center rounded-lg bg-live/10 text-sm font-semibold text-green-800 dark:bg-live/15 dark:text-live"
              >
                {t("demoGo")}
              </motion.p>
            ) : (
              <p className="flex h-full items-center text-sm text-neutral-700 dark:text-neutral-300">{t("demoPlace", { place })}</p>
            )}
          </div>
        </div>
        <ul className="mt-auto flex justify-around border-t border-neutral-200 pt-2 text-xs text-neutral-600 dark:text-neutral-400 dark:border-neutral-800" aria-hidden="true">
          {TABS.map((tab, n) => (
            <li key={tab} className={n === 0 ? "font-semibold text-accent" : ""}>
              {t(tab)}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
