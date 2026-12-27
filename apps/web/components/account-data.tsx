"use client";

import { useTranslations } from "next-intl";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, Panel, inputClass } from "@/components/floor/ui";
import { createClient } from "@/lib/supabase/client";

/** Download everything Dais holds about you, sign out, or delete your account. */
export function AccountData() {
  const t = useTranslations("account");
  const router = useRouter();
  const CONFIRM_WORD = t("confirmWord");
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState(false);
  const [confirm, setConfirm] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<null | "sole_org_admin" | "generic">(null);

  async function download() {
    setExporting(true);
    setExportError(false);
    const { data, error } = await createClient().rpc("export_my_data");
    setExporting(false);
    if (error || !data) {
      setExportError(true);
      return;
    }
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `dais-my-data-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function signOut() {
    await createClient().auth.signOut();
    router.push("/sign-in");
    router.refresh();
  }

  async function deleteAccount(event: React.FormEvent) {
    event.preventDefault();
    if (confirm.trim().toUpperCase() !== CONFIRM_WORD) return;
    setDeleting(true);
    setDeleteError(null);
    const supabase = createClient();
    const { error } = await supabase.rpc("delete_my_account");
    if (error) {
      setDeleting(false);
      setDeleteError(error.message.includes("sole_org_admin") ? "sole_org_admin" : "generic");
      return;
    }
    // The sign-in is gone on the server; clear the local session too.
    await supabase.auth.signOut({ scope: "local" });
    router.push("/sign-in?deleted=1");
    router.refresh();
  }

  const ready = confirm.trim().toUpperCase() === CONFIRM_WORD;

  return (
    <div className="flex flex-col gap-6">
      <Panel title={t("downloadTitle")} id="download">
        <p className="text-sm text-neutral-600 dark:text-neutral-400">{t("downloadBody")}</p>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <Button variant="primary" onClick={download} disabled={exporting}>
            {exporting ? t("downloading") : t("download")}
          </Button>
          {exportError && (
            <p role="alert" className="text-sm text-danger">
              {t("errorGeneric")}
            </p>
          )}
        </div>
      </Panel>

      <Panel title={t("signOutTitle")} id="sign-out">
        <p className="text-sm text-neutral-600 dark:text-neutral-400">{t("signOutBody")}</p>
        <Button className="mt-3" onClick={signOut}>
          {t("signOut")}
        </Button>
      </Panel>

      <Panel title={t("deleteTitle")} id="delete" className="border-danger/40 dark:border-danger/40">
        <p className="text-sm text-neutral-700 dark:text-neutral-300">{t("deleteBody")}</p>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-neutral-600 dark:text-neutral-400">
          <li>{t("deleteGone")}</li>
          <li>{t("deleteKept")}</li>
        </ul>
        <form onSubmit={deleteAccount} className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
          <label className="flex flex-1 flex-col gap-1 text-sm">
            {t("deleteConfirmLabel", { word: CONFIRM_WORD })}
            <input
              value={confirm}
              onChange={(event) => setConfirm(event.target.value)}
              autoComplete="off"
              spellCheck={false}
              className={inputClass}
            />
          </label>
          <Button type="submit" variant="destructive" disabled={!ready || deleting}>
            {deleting ? t("deleting") : t("delete")}
          </Button>
        </form>
        {deleteError && (
          <p role="alert" className="mt-3 text-sm text-danger">
            {deleteError === "sole_org_admin" ? t("errorSoleAdmin") : t("errorGeneric")}
          </p>
        )}
        <p className="mt-4 text-xs text-neutral-500">
          {t.rich("policy", { link: (chunks) => <Link href="/privacy" className="underline underline-offset-2">{chunks}</Link> })}
        </p>
      </Panel>
    </div>
  );
}
