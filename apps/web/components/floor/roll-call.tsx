"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { setAttendance, type Presence } from "@/lib/floor/actions";
import type { FloorData } from "@/lib/floor/types";
import { quorumNeeded } from "@/lib/rules";

export function quorumOf(data: FloorData) {
  const total = data.delegations.length;
  const present = data.delegations.filter((d) => d.present).length;
  const needed = quorumNeeded(total, data.rules);
  return { total, present, needed, met: total > 0 && present >= needed };
}

/** Roll call by delegation. Only the chair takes it, so quorum can't be self-reported. */
export function RollCall({ data }: { data: FloorData }) {
  const t = useTranslations("floor");
  const router = useRouter();
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const q = quorumOf(data);

  async function mark(delegation: string, presence: Presence) {
    setPending(delegation);
    setError(null);
    const res = await setAttendance(data.committee.id, data.sessionDate, delegation, presence);
    setPending(null);
    if (res.error) setError(t(`error_${res.error}`));
    router.refresh();
  }

  if (data.delegations.length === 0) {
    return <p className="text-sm text-neutral-600 dark:text-neutral-400">{t("noDelegations")}</p>;
  }

  return (
    <div className="flex flex-col gap-3">
      <p className={`text-sm font-medium ${q.met ? "text-live" : "text-warn"}`} aria-live="polite">
        {q.met ? t("quorumMet", { present: q.present, total: q.total, needed: q.needed }) : t("quorumMissing", { present: q.present, total: q.total, needed: q.needed })}
      </p>
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
      <ul className="flex flex-col divide-y divide-neutral-200 dark:divide-neutral-800">
        {data.delegations.map((d) => {
          const current: Presence = d.presentAndVoting ? "voting" : d.present ? "present" : "absent";
          return (
            <li key={d.name} className="flex items-center justify-between gap-2 py-1.5">
              <span className="min-w-0 truncate text-sm font-medium">
                {d.name}
                {d.userIds.length === 0 && <span className="sr-only"> {t("noAccount")}</span>}
              </span>
              <div role="radiogroup" aria-label={d.name} className="inline-flex shrink-0 rounded-lg bg-neutral-100 p-0.5 dark:bg-white/5">
                {(["absent", "present", "voting"] as Presence[]).map((p) => (
                  <button
                    key={p}
                    type="button"
                    role="radio"
                    aria-checked={current === p}
                    disabled={pending === d.name}
                    onClick={() => current !== p && mark(d.name, p)}
                    className={`min-h-9 rounded-md px-2 text-xs font-medium ${
                      current === p
                        ? p === "absent"
                          ? "bg-white text-neutral-700 shadow-sm dark:bg-neutral-800 dark:text-neutral-200"
                          : "bg-live/15 text-live"
                        : "text-neutral-500"
                    }`}
                  >
                    {t(`presence_${p}`)}
                  </button>
                ))}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
