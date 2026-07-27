"use client";

import { useTranslations } from "next-intl";
import type { PresenceUser } from "@/lib/realtime/use-committee-channel";

export function ChairPresenceIndicator({
  chairs,
  currentUserId,
}: {
  chairs: PresenceUser[];
  currentUserId: string;
}) {
  const t = useTranslations("queue");

  if (chairs.length === 0) return null;

  return (
    <div className="flex flex-wrap items-center gap-2 text-xs text-neutral-500">
      <span>{t("onlineNow")}</span>
      {chairs.map((chair) => (
        <span
          key={chair.userId}
          className="inline-flex items-center gap-1.5 rounded-full border border-neutral-200 px-2 py-1 dark:border-neutral-800"
        >
          <span className="h-1.5 w-1.5 rounded-full bg-green-500" />
          {chair.displayName}
          {chair.userId === currentUserId ? ` (${t("you")})` : ""}
        </span>
      ))}
    </div>
  );
}
