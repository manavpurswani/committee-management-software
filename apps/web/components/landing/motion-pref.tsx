"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import { useReducedMotion } from "framer-motion";
import { useTranslations } from "next-intl";

/** One page-wide switch for the looping demos (WCAG 2.2.2). Paused or reduced motion: demos show their last frame. */
const Ctx = createContext<{ still: boolean; paused: boolean; toggle: () => void }>({ still: false, paused: false, toggle: () => {} });

export function DemoMotion({ children }: { children: ReactNode }) {
  const reduced = useReducedMotion() ?? false;
  const [paused, setPaused] = useState(false);
  return <Ctx.Provider value={{ still: reduced || paused, paused, toggle: () => setPaused((p) => !p) }}>{children}</Ctx.Provider>;
}

export const useDemoStill = () => useContext(Ctx).still;

export function PauseDemos() {
  const t = useTranslations("landing");
  const { paused, toggle } = useContext(Ctx);
  const reduced = useReducedMotion();
  if (reduced) return null;
  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={paused}
      className="min-h-11 rounded-lg px-2.5 text-sm text-neutral-600 hover:bg-neutral-200/60 dark:text-neutral-400 dark:hover:bg-white/10"
    >
      {paused ? t("playDemos") : t("pauseDemos")}
    </button>
  );
}
