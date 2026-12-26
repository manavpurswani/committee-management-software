"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { JoinCodeInfo } from "@/lib/supabase/database.types";

type Status = "idle" | "saving" | "error" | "taken" | "required";

export function JoinForm({ code, info }: { code: string; info: JoinCodeInfo }) {
  const t = useTranslations("join");
  const router = useRouter();
  const [delegation, setDelegation] = useState("");
  const [status, setStatus] = useState<Status>("idle");
  const isDelegate = info.role === "delegate";
  const pickFromMatrix = isDelegate && info.has_matrix;

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setStatus("saving");
    const response = await fetch("/api/invites/claim", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code, delegation: isDelegate ? delegation || null : null }),
    });
    const body = await response.json().catch(() => ({}));
    if (response.ok && body.committeeId) {
      router.push(`/committee/${body.committeeId}`);
      return;
    }
    setStatus(body.error === "delegation_taken" ? "taken" : body.error === "delegation_required" ? "required" : "error");
  }

  const field =
    "min-h-11 rounded-md border border-neutral-300 bg-white px-3 py-2 text-base dark:border-neutral-700 dark:bg-neutral-900";

  return (
    <main className="mx-auto flex max-w-sm flex-col gap-6 px-6 py-16">
      <div className="text-center">
        <p className="text-sm text-neutral-500">{info.conference}</p>
        <h1 className="mt-1 text-2xl font-semibold">{t("joinCommittee", { committee: info.committee })}</h1>
        <p className="mt-2 text-sm text-neutral-600 dark:text-neutral-400">{t(`as_${info.role}`)}</p>
      </div>

      <form onSubmit={handleSubmit} className="flex flex-col gap-3">
        {pickFromMatrix && (
          <label className="flex flex-col gap-1 text-sm font-medium">
            {t("pickDelegation")}
            <select required value={delegation} onChange={(e) => setDelegation(e.target.value)} className={field}>
              <option value="">{t("pickDelegationPlaceholder")}</option>
              {info.delegations.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
            {info.delegations.length === 0 && <span className="text-sm font-normal text-red-600">{t("noneLeft")}</span>}
          </label>
        )}
        {isDelegate && !info.has_matrix && (
          <label className="flex flex-col gap-1 text-sm font-medium">
            {t("delegationLabel")}
            <input
              value={delegation}
              onChange={(event) => setDelegation(event.target.value)}
              placeholder={t("delegationPlaceholder")}
              maxLength={120}
              className={field}
            />
            <span className="text-xs font-normal text-neutral-500">{t("delegationHint")}</span>
          </label>
        )}
        <button
          type="submit"
          disabled={status === "saving" || (pickFromMatrix && info.delegations.length === 0)}
          className="min-h-11 rounded-md bg-accent px-3 py-2 text-base font-medium text-accent-ink transition-transform duration-100 active:scale-[0.98] disabled:opacity-50"
        >
          {status === "saving" ? t("joining") : t("submit")}
        </button>
        <p role="alert" className="min-h-5 text-sm text-red-600">
          {status === "taken" ? t("errorTaken") : status === "required" ? t("errorRequired") : status === "error" ? t("errorGeneric") : ""}
        </p>
      </form>
    </main>
  );
}
