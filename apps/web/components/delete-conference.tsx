"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, inputClass } from "@/components/floor/ui";
import { createClient } from "@/lib/supabase/client";

/** Permanent delete, guarded by typing the conference's name. */
export function DeleteConference({ conferenceId, name }: { conferenceId: string; name: string }) {
  const t = useTranslations("conferences");
  const router = useRouter();
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const ready = typed.trim() === name.trim();

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!ready) return;
    setBusy(true);
    setError(false);
    const { error: rpcError } = await createClient().rpc("delete_conference", { p_conference: conferenceId, p_confirm: typed });
    if (rpcError) {
      setBusy(false);
      setError(true);
      return;
    }
    router.push("/admin");
    router.refresh();
  }

  return (
    <section aria-labelledby="delete-conference" className="rounded-xl border border-danger/40 p-4">
      <h2 id="delete-conference" className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">
        {t("deleteTitle")}
      </h2>
      <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">{t("deleteBody")}</p>
      <form onSubmit={submit} className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-end">
        <label className="flex flex-1 flex-col gap-1 text-sm">
          {t("deleteConfirmLabel", { name })}
          <input value={typed} onChange={(event) => setTyped(event.target.value)} autoComplete="off" spellCheck={false} className={inputClass} />
        </label>
        <Button type="submit" variant="destructive" disabled={!ready || busy}>
          {busy ? t("deleting") : t("delete")}
        </Button>
      </form>
      {error && (
        <p role="alert" className="mt-2 text-sm text-danger">
          {t("deleteError")}
        </p>
      )}
    </section>
  );
}
