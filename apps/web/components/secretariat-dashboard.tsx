"use client";

import { useTranslations } from "next-intl";
import Link from "next/link";
import { usePollRefresh } from "@/lib/realtime/use-poll-refresh";

export type CommitteeStatus = {
  id: string;
  name: string;
  mode: string | null;
  speakerCount: number;
  pendingRequestCount: number;
  hasStuckRequest: boolean;
};

export function SecretariatDashboard({ committees }: { committees: CommitteeStatus[] }) {
  const t = useTranslations("dashboard");

  usePollRefresh(5000);

  if (committees.length === 0) {
    return <p className="text-sm text-neutral-500">{t("empty")}</p>;
  }

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      {committees.map((committee) => (
        <Link
          key={committee.id}
          href={`/committee/${committee.id}`}
          className="rounded border border-neutral-200 p-4 hover:border-neutral-400 dark:border-neutral-800"
        >
          <p className="font-medium">{committee.name}</p>
          <p className="text-sm text-neutral-500">
            {committee.mode ? t(`mode_${committee.mode}`) : t("mode_none")}
          </p>
          <p className="text-sm text-neutral-500">
            {t("speakersWaiting", { count: committee.speakerCount })}
          </p>
          <p
            className={`text-sm ${committee.hasStuckRequest ? "font-medium text-red-600" : "text-neutral-500"}`}
          >
            {t("pendingRequests", { count: committee.pendingRequestCount })}
            {committee.hasStuckRequest ? ` — ${t("stuckFlag")}` : ""}
          </p>
        </Link>
      ))}
    </div>
  );
}
