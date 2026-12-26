"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { raiseMotion, withdrawMotion } from "@/lib/floor/actions";
import type { FloorData } from "@/lib/floor/types";
import type { MotionType } from "@/lib/supabase/database.types";
import { MOTIONS, POINTS } from "./motions-panel";
import { Button, Chip, Panel, inputClass } from "./ui";

/**
 * Points and motions for delegates, each with a one-line explanation of
 * when to use it, because first-timers rarely know the difference.
 */
export function DelegateMotions({ data }: { data: FloorData }) {
  const t = useTranslations("floor");
  const tm = useTranslations("motions");
  const router = useRouter();
  const [type, setType] = useState<MotionType | null>(null);
  const [topic, setTopic] = useState("");
  const [total, setTotal] = useState(10);
  const [each, setEach] = useState(60);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const mine = data.motions.filter((m) => m.delegateId === data.me.userId).slice(-6).reverse();

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!type) return;
    setBusy(true);
    const params =
      type === "moderated_caucus"
        ? { topic: topic.trim(), total_time_seconds: Math.round(total * 60), speaking_time_seconds: each }
        : type === "unmoderated_caucus"
          ? { total_time_seconds: Math.round(total * 60) }
          : null;
    const res = await raiseMotion(data.committee.id, type, params, { userId: data.me.userId });
    setBusy(false);
    setMessage(res.error ? { ok: false, text: t(`error_${res.error}`) } : { ok: true, text: t("motionSent") });
    if (!res.error) {
      setType(null);
      setTopic("");
    }
    router.refresh();
  }

  const option = (m: MotionType) => (
    <li key={m}>
      <label className={`flex cursor-pointer gap-3 rounded-lg border p-3 ${type === m ? "border-accent bg-accent/5" : "border-neutral-200 dark:border-neutral-800"}`}>
        <input type="radio" name="motion" value={m} checked={type === m} onChange={() => setType(m)} className="mt-1 h-4 w-4 accent-[rgb(var(--accent))]" />
        <span>
          <span className="block font-medium">{tm(`type_${m}`)}</span>
          <span className="block text-sm text-neutral-600 dark:text-neutral-400">{t(`help_${m}`)}</span>
        </span>
      </label>
    </li>
  );

  return (
    <>
      <form onSubmit={submit} className="flex flex-col gap-4">
        <Panel title={tm("pointsGroup")}>
          <p className="mb-2 text-sm text-neutral-600 dark:text-neutral-400">{t("pointsIntro")}</p>
          <ul className="flex flex-col gap-2">{POINTS.map(option)}</ul>
        </Panel>
        <Panel title={tm("motionsGroup")}>
          <p className="mb-2 text-sm text-neutral-600 dark:text-neutral-400">{t("motionsIntro")}</p>
          <ul className="flex flex-col gap-2">{MOTIONS.map(option)}</ul>
        </Panel>

        {type && (
          <div className="sticky bottom-20 z-[5] rounded-xl border border-accent/40 bg-[var(--background)] p-3 shadow-lg">
            {(type === "moderated_caucus" || type === "unmoderated_caucus") && (
              <div className="mb-3 grid grid-cols-2 gap-2">
                {type === "moderated_caucus" && (
                  <label className="col-span-2 flex flex-col gap-1 text-xs text-neutral-600 dark:text-neutral-400">
                    {t("caucusTopicLabel")}
                    <input value={topic} onChange={(e) => setTopic(e.target.value)} maxLength={200} className={inputClass} />
                  </label>
                )}
                <label className="flex flex-col gap-1 text-xs text-neutral-600 dark:text-neutral-400">
                  {t("totalMinutes")}
                  <input type="number" min={1} max={120} step={0.5} value={total} onChange={(e) => setTotal(Number(e.target.value))} className={`${inputClass} tabular`} />
                </label>
                {type === "moderated_caucus" && (
                  <label className="flex flex-col gap-1 text-xs text-neutral-600 dark:text-neutral-400">
                    {t("secondsEach")}
                    <input type="number" min={10} max={600} step={5} value={each} onChange={(e) => setEach(Number(e.target.value))} className={`${inputClass} tabular`} />
                  </label>
                )}
              </div>
            )}
            <Button type="submit" variant="primary" size="lg" className="w-full" disabled={busy}>
              {t("sendToChair", { motion: tm(`type_${type}`) })}
            </Button>
          </div>
        )}
        {message && (
          <p role="status" className={`text-sm ${message.ok ? "text-live" : "text-danger"}`}>
            {message.text}
          </p>
        )}
      </form>

      {mine.length > 0 && (
        <Panel title={t("yourMotions")}>
          <ul className="flex flex-col gap-2">
            {mine.map((m) => (
              <li key={m.id} className="flex items-center justify-between gap-2 text-sm">
                <span className="min-w-0">{tm(`type_${m.type}`)}</span>
                <span className="flex items-center gap-2">
                  <Chip tone={m.status === "approved" || m.result === "passed" ? "live" : m.status === "rejected" || m.result === "failed" ? "danger" : "neutral"}>
                    {m.result ? t(`result_${m.result}`) : tm(`status_${m.status}`)}
                  </Chip>
                  {m.status === "pending" && (
                    <Button size="sm" variant="ghost" onClick={async () => { await withdrawMotion(m.id); router.refresh(); }}>
                      {t("withdraw")}
                    </Button>
                  )}
                </span>
              </li>
            ))}
          </ul>
        </Panel>
      )}
    </>
  );
}
