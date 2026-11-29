"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import type { Database, MotionType, VoteValue } from "@/lib/supabase/database.types";
import { votesToPass, type Rules } from "@/lib/rules";
import { sessionUpdateFor } from "@/lib/motions";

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
  rules,
  canAbstain = true,
}: {
  motion: Motion;
  sessionId: string;
  votes: Vote[];
  isChair: boolean;
  chairId?: string;
  currentUserId: string;
  canVote: boolean;
  rules: Rules;
  /** Delegates marked present-and-voting can't abstain. */
  canAbstain?: boolean;
}) {
  const t = useTranslations("voting");
  const router = useRouter();

  const forCount = votes.filter((v) => v.value === "for").length;
  const againstCount = votes.filter((v) => v.value === "against").length;
  const abstainCount = votes.filter((v) => v.value === "abstain").length;
  const decisive = forCount + againstCount;
  const forPct = pct(forCount, decisive);
  // Abstentions don't count: the majority is of members voting for or against.
  const substantive = motion.motion_type === "vote_on_resolution" || motion.motion_type === "vote_on_amendment";
  const needed = votesToPass(motion.motion_type as MotionType, decisive, rules);
  const passes = decisive > 0 && forCount >= needed;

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
      .update({
        status: "closed",
        resolved_at: now,
        resolved_by: chairId,
        result: passes ? "passed" : "failed",
        vote_tally: { for: forCount, against: againstCount, abstain: abstainCount, needed, voting: decisive },
      })
      .eq("id", motion.id);
    if (substantive) {
      await supabase.from("sessions").update({ mode: "not_started", mode_started_at: now }).eq("id", sessionId);
    } else if (passes) {
      // A procedural motion the committee passed takes effect (a caucus starts, the list opens).
      const update = sessionUpdateFor(motion);
      if (update) await supabase.from("sessions").update(update).eq("id", sessionId);
    }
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
          {canAbstain && substantive && <button
            onClick={() => castVote("abstain")}
            className={`rounded border px-3 py-2 text-sm ${myVote === "abstain" ? "border-neutral-900 dark:border-white" : "border-neutral-300 dark:border-neutral-700"}`}
          >
            {t("voteAbstain")}
          </button>}
        </div>
      )}

      {isChair && (
        <div className="flex flex-col gap-2 border-t border-neutral-200 pt-3 dark:border-neutral-800">
          <p className="text-sm">
            {substantive ? t("substantiveRule", { share: Math.round(rules.substantiveMajority * 100) }) : t("proceduralRule", { share: Math.round(rules.simpleMajority * 100) })}
          </p>
          <p className="text-lg font-semibold tabular-nums" aria-live="polite">
            <span className={passes ? "text-green-600" : "text-red-600"}>{passes ? t("passes") : t("fails")}</span>{" "}
            <span className="text-sm font-normal text-neutral-500">{t("needed", { needed, voting: decisive, pct: forPct.toFixed(0) })}</span>
          </p>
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
