"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import type { Database, MotionType } from "@/lib/supabase/database.types";
import { rankMotions, type Rules } from "@/lib/rules";

type Motion = Database["public"]["Tables"]["motions"]["Row"] & {
  delegateName: string | null;
};

// Approving certain motions changes the committee's procedural mode — the
// chair is still the one deciding to approve, this just applies the
// resulting state change rather than making any procedural judgment call.
function sessionUpdateFor(motion: Motion) {
  const now = new Date().toISOString();
  const params = (motion.params as Record<string, unknown> | null) ?? {};

  switch (motion.motion_type as MotionType) {
    case "open_gsl":
      return { mode: "gsl" as const, mode_started_at: now };
    case "close_gsl":
      return { mode: "not_started" as const, mode_started_at: now };
    case "moderated_caucus":
      return {
        mode: "moderated_caucus" as const,
        mode_started_at: now,
        topic: typeof params.topic === "string" ? params.topic : null,
        speaking_time_seconds:
          typeof params.speaking_time_seconds === "number" ? params.speaking_time_seconds : 60,
        total_time_seconds:
          typeof params.total_time_seconds === "number" ? params.total_time_seconds : 600,
      };
    case "unmoderated_caucus":
      return {
        mode: "unmoderated_caucus" as const,
        mode_started_at: now,
        total_time_seconds:
          typeof params.total_time_seconds === "number" ? params.total_time_seconds : 600,
      };
    case "vote_on_resolution":
    case "vote_on_amendment":
      return { mode: "voting_procedure" as const, mode_started_at: now };
    default:
      return null;
  }
}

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
