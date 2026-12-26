"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import type { Result } from "@/lib/floor/actions";

/**
 * Runs a floor action, then refreshes the page. Buttons stay disabled until
 * the fresh state has rendered, so a quick second press ("next speaker"
 * twice) acts on what is really on the floor, not on the list from before.
 */
export function useFloorAction() {
  const t = useTranslations("floor");
  const router = useRouter();
  const [saving, setSaving] = useState(false);
  const [refreshing, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  async function run(action: () => Promise<Result>) {
    setSaving(true);
    setError(null);
    const res = await action();
    if (res.error) setError(t(`error_${res.error}`));
    startTransition(() => {
      setSaving(false);
      router.refresh();
    });
    return res;
  }

  return { run, busy: saving || refreshing, error, setError };
}
