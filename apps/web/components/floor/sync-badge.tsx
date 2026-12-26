"use client";

import { useTranslations } from "next-intl";
import type { SyncStatus } from "@/lib/realtime/use-floor-sync";
import { Chip } from "./ui";

/** Says plainly when this screen may be behind, instead of showing stale data as if it were live. */
export function SyncBadge({ status }: { status: SyncStatus }) {
  const t = useTranslations("floor");
  if (status === "live") {
    return (
      <Chip tone="live">
        <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-current" />
        {t("sync_live")}
      </Chip>
    );
  }
  return (
    <Chip tone={status === "offline" ? "warn" : "neutral"}>
      <span role="status">{t(`sync_${status}`)}</span>
    </Chip>
  );
}
