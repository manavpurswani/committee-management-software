"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type { Database, MotionType } from "@/lib/supabase/database.types";

type Motion = Database["public"]["Tables"]["motions"]["Row"];

const POINTS: MotionType[] = [
  "point_of_order",
  "point_of_personal_privilege",
  "point_of_inquiry",
];

const MOTIONS: MotionType[] = [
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

export function RaiseMotionForm({
  committeeId,
  delegateId,
  myMotions,
}: {
  committeeId: string;
  delegateId: string;
  myMotions: Motion[];
}) {
  const t = useTranslations("motions");
  const router = useRouter();
  const [motionType, setMotionType] = useState<MotionType>("point_of_order");
  const [topic, setTopic] = useState("");
  const [speakingTime, setSpeakingTime] = useState("60");
  const [totalTime, setTotalTime] = useState("600");
  const [status, setStatus] = useState<"idle" | "saving" | "error">("idle");

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setStatus("saving");

    const params =
      motionType === "moderated_caucus"
        ? {
            topic,
            speaking_time_seconds: Number(speakingTime),
            total_time_seconds: Number(totalTime),
          }
        : motionType === "unmoderated_caucus"
          ? { total_time_seconds: Number(totalTime) }
          : null;

    const supabase = createClient();
    const { error } = await supabase.from("motions").insert({
      committee_id: committeeId,
      delegate_id: delegateId,
      motion_type: motionType,
      params,
    });

    if (error) {
      setStatus("error");
      return;
    }

    setStatus("idle");
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-4">
      <h2 className="text-sm font-semibold uppercase text-neutral-500">{t("raiseTitle")}</h2>

      <form onSubmit={handleSubmit} className="flex flex-wrap items-end gap-2">
        <label className="flex flex-col gap-1 text-sm">
          {t("typeLabel")}
          <select
            value={motionType}
            onChange={(event) => setMotionType(event.target.value as MotionType)}
            className="rounded border border-neutral-300 px-3 py-2 dark:border-neutral-700 dark:bg-neutral-900"
          >
            <optgroup label={t("pointsGroup")}>
              {POINTS.map((type) => (
                <option key={type} value={type}>
                  {t(`type_${type}`)}
                </option>
              ))}
            </optgroup>
            <optgroup label={t("motionsGroup")}>
              {MOTIONS.map((type) => (
                <option key={type} value={type}>
                  {t(`type_${type}`)}
                </option>
              ))}
            </optgroup>
          </select>
        </label>

        {motionType === "moderated_caucus" && (
          <label className="flex flex-col gap-1 text-sm">
            {t("topicLabel")}
            <input
              value={topic}
              onChange={(event) => setTopic(event.target.value)}
              className="rounded border border-neutral-300 px-3 py-2 dark:border-neutral-700 dark:bg-neutral-900"
            />
          </label>
        )}

        {motionType === "moderated_caucus" && (
          <label className="flex flex-col gap-1 text-sm">
            {t("speakingTimeLabel")}
            <input
              type="number"
              min={10}
              value={speakingTime}
              onChange={(event) => setSpeakingTime(event.target.value)}
              className="w-24 rounded border border-neutral-300 px-3 py-2 dark:border-neutral-700 dark:bg-neutral-900"
            />
          </label>
        )}

        {(motionType === "moderated_caucus" || motionType === "unmoderated_caucus") && (
          <label className="flex flex-col gap-1 text-sm">
            {t("totalTimeLabel")}
            <input
              type="number"
              min={30}
              value={totalTime}
              onChange={(event) => setTotalTime(event.target.value)}
              className="w-24 rounded border border-neutral-300 px-3 py-2 dark:border-neutral-700 dark:bg-neutral-900"
            />
          </label>
        )}

        <button
          type="submit"
          disabled={status === "saving"}
          className="rounded bg-neutral-900 px-3 py-2 text-sm font-medium text-white disabled:opacity-50 dark:bg-white dark:text-neutral-900"
        >
          {t("raiseSubmit")}
        </button>
      </form>
      {status === "error" && <p className="text-sm text-red-600">{t("errorGeneric")}</p>}

      {myMotions.length > 0 && (
        <div>
          <h3 className="mb-1 text-xs font-semibold uppercase text-neutral-500">
            {t("yourMotionsTitle")}
          </h3>
          <ul className="flex flex-col gap-1 text-sm">
            {myMotions.map((motion) => (
              <li key={motion.id} className="text-neutral-600 dark:text-neutral-400">
                {t(`type_${motion.motion_type}`)} — {t(`status_${motion.status}`)}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
