"use client";

import { motion, useInView } from "framer-motion";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { useDemoStill } from "./motion-pref";

// Phones vote one by one; the count and the rule update as they do. NMUN-style
// rules: more yes than no passes, abstentions don't count.
const BALLOTS = ["for", "for", "against", "for", "abstain", "for", "against", "for", "for", "abstain", "for", "against"] as const;
const ease = [0.16, 1, 0.3, 1] as const;

export function VoteDemo() {
  const t = useTranslations("landing");
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { amount: 0.4 });
  const still = useDemoStill();
  const [n, setN] = useState<number>(BALLOTS.length);
  const cast = still ? BALLOTS.length : n;

  useEffect(() => {
    if (still || !inView) return;
    const id = setTimeout(() => setN((x) => (x >= BALLOTS.length ? 3 : x + 1)), n >= BALLOTS.length ? 2600 : 450);
    return () => clearTimeout(id);
  }, [n, inView, still]);

  const counts = { for: 0, against: 0, abstain: 0 };
  BALLOTS.slice(0, cast).forEach((b) => counts[b]++);
  const voting = counts.for + counts.against;
  const needed = Math.floor(voting / 2) + 1;
  const done = cast === BALLOTS.length;

  return (
    <div ref={ref} role="img" aria-label={t("voteLabel")} className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-sm dark:border-neutral-800 dark:bg-white/[0.04]">
      <div className="flex items-center justify-between">
        <p className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">{t("voteOpen")}</p>
        <span className="rounded-full bg-accent/10 px-2 py-0.5 text-xs text-accent dark:bg-accent/15">{t("voteResolution")}</span>
      </div>
      <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">{t("voteMovedBy")}</p>
      <div className="mt-4 grid grid-cols-3 gap-2">
        {(["for", "against", "abstain"] as const).map((k) => (
          <div key={k} className="rounded-xl bg-neutral-100 p-3 text-center dark:bg-white/5">
            <p className="tabular text-3xl font-semibold text-neutral-900 dark:text-neutral-100">{counts[k]}</p>
            <p className="text-xs text-neutral-600 dark:text-neutral-400">{t(`vote_${k}`)}</p>
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-neutral-200 dark:bg-neutral-800">
              <motion.div
                className={`h-full origin-left rounded-full ${k === "for" ? "bg-live" : k === "against" ? "bg-danger" : "bg-neutral-400"}`}
                animate={{ scaleX: counts[k] / BALLOTS.length }}
                transition={{ duration: still ? 0 : 0.25, ease }}
              />
            </div>
          </div>
        ))}
      </div>
      <p className="mt-4 text-sm text-neutral-700 dark:text-neutral-300">{t("voteRule")}</p>
      <p className="mt-1 flex items-baseline gap-2">
        <span className={`text-lg font-semibold ${!done ? "text-neutral-600 dark:text-neutral-400" : counts.for >= needed ? "text-live" : "text-danger"}`}>
          {!done ? t("voteCounting", { cast, total: BALLOTS.length }) : counts.for >= needed ? t("votePasses") : t("voteFails")}
        </span>
        <span className="tabular text-sm text-neutral-600 dark:text-neutral-400">{t("voteNeeds", { needed, voting })}</span>
      </p>
      <div className="mt-4 flex justify-end">
        <span className={`inline-flex min-h-9 items-center rounded-lg px-3 text-sm font-medium ${done ? "bg-accent text-accent-ink" : "bg-neutral-200 text-neutral-600 dark:text-neutral-400 dark:bg-neutral-800"}`}>
          {t("voteClose")}
        </span>
      </div>
    </div>
  );
}
