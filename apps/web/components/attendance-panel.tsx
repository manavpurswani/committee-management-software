"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

export type AttendanceMember = {
  delegateId: string;
  displayName: string | null;
  delegation: string | null;
  present: boolean;
  presentAndVoting: boolean;
};

export function AttendancePanel({
  committeeId,
  sessionDate,
  members,
  quorumNeeded,
}: {
  committeeId: string;
  sessionDate: string;
  members: AttendanceMember[];
  /** Members needed for quorum under the conference's rules. */
  quorumNeeded?: number;
}) {
  const t = useTranslations("attendance");
  const router = useRouter();

  async function setStatus(delegateId: string, present: boolean, presentAndVoting: boolean) {
    const supabase = createClient();
    await supabase.from("attendance").upsert(
      {
        committee_id: committeeId,
        delegate_id: delegateId,
        session_date: sessionDate,
        present,
        present_and_voting: presentAndVoting,
      },
      { onConflict: "committee_id,delegate_id,session_date" }
    );
    router.refresh();
  }

  const presentCount = members.filter((m) => m.present).length;
  const votingCount = members.filter((m) => m.presentAndVoting).length;

  return (
    <div className="flex flex-col gap-2">
      <h2 className="text-sm font-semibold uppercase text-neutral-500">
        {t("title", { present: presentCount, voting: votingCount, total: members.length })}
      </h2>
      {quorumNeeded !== undefined && members.length > 0 && (
        <p
          role="status"
          className={`text-sm font-medium ${presentCount >= quorumNeeded ? "text-emerald-700 dark:text-emerald-400" : "text-amber-700 dark:text-amber-400"}`}
        >
          {presentCount >= quorumNeeded ? t("quorumMet", { needed: quorumNeeded }) : t("quorumNotMet", { needed: quorumNeeded, missing: quorumNeeded - presentCount })}
        </p>
      )}
      {members.length === 0 ? (
        <p className="text-sm text-neutral-500">{t("empty")}</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {members.map((member) => {
            const state = member.presentAndVoting ? "voting" : member.present ? "present" : "absent";
            return (
              <li
                key={member.delegateId}
                className="flex items-center justify-between rounded border border-neutral-200 p-3 text-sm dark:border-neutral-800"
              >
                <div>
                  <p className="font-medium">{member.displayName}</p>
                  {member.delegation && (
                    <p className="text-neutral-500">{member.delegation}</p>
                  )}
                </div>
                <div className="flex gap-1">
                  <button
                    onClick={() => setStatus(member.delegateId, false, false)}
                    className={`rounded border px-2 py-1 text-xs ${
                      state === "absent"
                        ? "border-neutral-900 dark:border-white"
                        : "border-neutral-300 dark:border-neutral-700"
                    }`}
                  >
                    {t("absent")}
                  </button>
                  <button
                    onClick={() => setStatus(member.delegateId, true, false)}
                    className={`rounded border px-2 py-1 text-xs ${
                      state === "present"
                        ? "border-neutral-900 dark:border-white"
                        : "border-neutral-300 dark:border-neutral-700"
                    }`}
                  >
                    {t("present")}
                  </button>
                  <button
                    onClick={() => setStatus(member.delegateId, true, true)}
                    className={`rounded border px-2 py-1 text-xs ${
                      state === "voting"
                        ? "border-neutral-900 dark:border-white"
                        : "border-neutral-300 dark:border-neutral-700"
                    }`}
                  >
                    {t("presentAndVoting")}
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
