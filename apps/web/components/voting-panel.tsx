"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type { Database, VoteValue } from "@/lib/supabase/database.types";

type Motion = Database["public"]["Tables"]["motions"]["Row"];
type Vote = Database["public"]["Tables"]["votes"]["Row"];

function pct(numerator: number, denominator: number) {
  if (denominator === 0) return 0;
  return (numerator / denominator) * 100;
}

export function VotingPanel({
  motion,
  sessionId,
  votes,
  isChair,
  chairId,
  currentUserId,
  canVote,
}: {
  motion: Motion;
  sessionId: string;
  votes: Vote[];
  isChair: boolean;
  chairId?: string;
  currentUserId: string;
  canVote: boolean;
}) {
  const t = useTranslations("voting");
  const router = useRouter();
  const [customThreshold, setCustomThreshold] = useState(50);

  const forCount = votes.filter((v) => v.value === "for").length;
  const againstCount = votes.filter((v) => v.value === "against").length;
  const abstainCount = votes.filter((v) => v.value === "abstain").length;
  const decisive = forCount + againstCount;
  const forPct = pct(forCount, decisive);

  const myVote = votes.find((v) => v.delegate_id === currentUserId)?.value;

  async function castVote(value: VoteValue) {
    const supabase = createClient();
    await supabase
      .from("votes")
      .upsert(
        { motion_id: motion.id, delegate_id: currentUserId, value },
        { onConflict: "motion_id,delegate_id" }
      );
    router.refresh();
  }

  async function handleCloseVote() {
    if (!chairId) return;
    const supabase = createClient();
    const now = new Date().toISOString();
    await supabase
      .from("motions")
      .update({ status: "closed", resolved_at: now, resolved_by: chairId })
      .eq("id", motion.id);
    await supabase
      .from("sessions")
      .update({ mode: "not_started", mode_started_at: now })
      .eq("id", sessionId);
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-3 rounded border border-neutral-200 p-4 dark:border-neutral-800">
      <h2 className="text-sm font-semibold uppercase text-neutral-500">{t("title")}</h2>

      <div className="flex gap-4 text-sm">
        <span>{t("for", { count: forCount })}</span>
        <span>{t("against", { count: againstCount })}</span>
        <span>{t("abstain", { count: abstainCount })}</span>
      </div>

      {canVote && (
        <div className="flex gap-2">
          <button
            onClick={() => castVote("for")}
            className={`rounded border px-3 py-2 text-sm ${myVote === "for" ? "border-neutral-900 dark:border-white" : "border-neutral-300 dark:border-neutral-700"}`}
          >
            {t("voteFor")}
          </button>
          <button
            onClick={() => castVote("against")}
            className={`rounded border px-3 py-2 text-sm ${myVote === "against" ? "border-neutral-900 dark:border-white" : "border-neutral-300 dark:border-neutral-700"}`}
          >
            {t("voteAgainst")}
          </button>
          <button
            onClick={() => castVote("abstain")}
            className={`rounded border px-3 py-2 text-sm ${myVote === "abstain" ? "border-neutral-900 dark:border-white" : "border-neutral-300 dark:border-neutral-700"}`}
          >
            {t("voteAbstain")}
          </button>
        </div>
      )}

      {isChair && (
        <div className="flex flex-col gap-2 border-t border-neutral-200 pt-3 dark:border-neutral-800">
          <p className="text-sm">
            {t("simpleMajority")}:{" "}
            <span className={forPct > 50 ? "text-green-600" : "text-red-600"}>
              {forPct > 50 ? t("passes") : t("fails")}
            </span>{" "}
            ({forPct.toFixed(0)}%)
          </p>
          <p className="text-sm">
            {t("twoThirds")}:{" "}
            <span className={forPct >= (2 / 3) * 100 ? "text-green-600" : "text-red-600"}>
              {forPct >= (2 / 3) * 100 ? t("passes") : t("fails")}
            </span>
          </p>
          <div className="flex items-center gap-2 text-sm">
            <label className="flex items-center gap-2">
              {t("customThreshold")}
              <input
                type="number"
                min={1}
                max={100}
                value={customThreshold}
                onChange={(event) => setCustomThreshold(Number(event.target.value))}
                className="w-16 rounded border border-neutral-300 px-2 py-1 dark:border-neutral-700 dark:bg-neutral-900"
              />
              %
            </label>
            <span className={forPct >= customThreshold ? "text-green-600" : "text-red-600"}>
              {forPct >= customThreshold ? t("passes") : t("fails")}
            </span>
          </div>

          <button
            onClick={handleCloseVote}
            className="mt-2 self-start rounded bg-neutral-900 px-3 py-2 text-sm font-medium text-white dark:bg-white dark:text-neutral-900"
          >
            {t("closeVote")}
          </button>
        </div>
      )}
    </div>
  );
}
