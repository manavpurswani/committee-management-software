"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import type { Database, MotionType } from "@/lib/supabase/database.types";
import { rankMotions, type Rules } from "@/lib/rules";
import { PROCEDURAL_VOTES, sessionUpdateFor } from "@/lib/motions";

type Motion = Database["public"]["Tables"]["motions"]["Row"] & {
  delegateName: string | null;
};

export function MotionsQueue({
  sessionId,
  chairId,
  motions,
  rules,
}: {
  sessionId: string;
  chairId: string;
  motions: Motion[];
  /** When given, pending motions are listed by precedence (most disruptive first). */
  rules?: Rules;
}) {
  const t = useTranslations("motions");
  const router = useRouter();

  async function handleResolve(motion: Motion, approve: boolean) {
    const supabase = createClient();
    const now = new Date().toISOString();
    const isVoteMotion =
      motion.motion_type === "vote_on_resolution" || motion.motion_type === "vote_on_amendment";

    await supabase
      .from("motions")
      .update({
        // Vote motions become the active vote (status 'in_vote') rather
        // than a plain 'approved' — that's what marks which motion the
        // voting panel is currently tallying.
        status: approve ? (isVoteMotion ? "in_vote" : "approved") : "rejected",
        resolved_at: now,
        resolved_by: chairId,
      })
      .eq("id", motion.id);

    if (approve) {
      const sessionUpdate = sessionUpdateFor(motion);
      if (sessionUpdate) {
        await supabase.from("sessions").update(sessionUpdate).eq("id", sessionId);
      }
    }

    router.refresh();
  }

  async function handlePutToVote(motion: Motion) {
    const supabase = createClient();
    // The voting panel opens for whichever motion is in_vote; the committee's mode stays as it is until the result.
    await supabase.from("motions").update({ status: "in_vote" }).eq("id", motion.id);
    router.refresh();
  }

  const voteOpen = motions.some((m) => m.status === "in_vote");
  const pendingRaw = motions.filter((m) => m.status === "pending");
  const pending = rules ? rankMotions(pendingRaw, rules) : pendingRaw;

  return (
    <div className="flex flex-col gap-2">
      <h2 className="text-sm font-semibold uppercase text-neutral-500">
        {t("queueTitle", { count: pending.length })}
      </h2>
      {pending.length === 0 ? (
        <p className="text-sm text-neutral-500">{t("queueEmpty")}</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {pending.map((motion) => (
            <li
              key={motion.id}
              className="flex items-center justify-between rounded border border-neutral-200 p-3 text-sm dark:border-neutral-800"
            >
              <div>
                <p className="font-medium">{t(`type_${motion.motion_type}`)}</p>
                <p className="text-neutral-500">{motion.delegateName}</p>
                {motion.motion_type === "moderated_caucus" &&
                  motion.params &&
                  typeof (motion.params as Record<string, unknown>).topic === "string" && (
                    <p className="text-neutral-500">
                      {(motion.params as Record<string, unknown>).topic as string}
                    </p>
                  )}
              </div>
              <div className="flex gap-2">
                {PROCEDURAL_VOTES.includes(motion.motion_type as MotionType) && (
                  <button
                    onClick={() => handlePutToVote(motion)}
                    disabled={voteOpen}
                    title={voteOpen ? t("voteOpen") : undefined}
                    className="rounded bg-neutral-900 px-2 py-1 text-white disabled:opacity-40 dark:bg-white dark:text-neutral-900"
                  >
                    {t("putToVote")}
                  </button>
                )}
                <button
                  onClick={() => handleResolve(motion, true)}
                  className="rounded bg-neutral-900 px-2 py-1 text-white dark:bg-white dark:text-neutral-900"
                >
                  {t("approve")}
                </button>
                <button
                  onClick={() => handleResolve(motion, false)}
                  className="rounded border border-neutral-300 px-2 py-1 dark:border-neutral-700"
                >
                  {t("reject")}
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
