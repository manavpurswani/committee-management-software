"use client";

import { useTranslations } from "next-intl";
import Link from "next/link";
import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { register, type RegisterState } from "@/app/register/[id]/actions";

function Submit() {
  const t = useTranslations("register");
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className="rounded bg-neutral-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-50 dark:bg-white dark:text-neutral-900">
      {pending ? t("sending") : t("submit")}
    </button>
  );
}

export function RegisterForm({ conferenceId, committees }: { conferenceId: string; committees: { id: string; name: string }[] }) {
  const t = useTranslations("register");
  const [state, action] = useActionState<RegisterState, FormData>(register.bind(null, conferenceId), { ok: false, error: null });
  const input = "w-full rounded border border-neutral-300 bg-transparent px-3 py-2 text-sm dark:border-neutral-700";

  if (state.ok) {
    return <p className="rounded border border-emerald-300 bg-emerald-50 p-4 text-sm text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-200">{t("done")}</p>;
  }
  return (
    <form action={action} className="flex flex-col gap-3">
      <label className="text-sm">
        <span className="mb-1 block font-medium">{t("name")}</span>
        <input name="name" required maxLength={120} autoComplete="name" className={input} />
      </label>
      <label className="text-sm">
        <span className="mb-1 block font-medium">{t("email")}</span>
        <input name="email" type="email" required maxLength={254} autoComplete="email" className={input} />
        <span className="mt-1 block text-xs text-neutral-500">{t("emailHint")}</span>
      </label>
      <label className="text-sm">
        <span className="mb-1 block font-medium">{t("school")}</span>
        <input name="school" maxLength={160} className={input} />
      </label>
      {committees.length > 0 && (
        <fieldset className="text-sm">
          <legend className="mb-1 font-medium">{t("committees")}</legend>
          <div className="grid gap-1 sm:grid-cols-2">
            {committees.map((c) => (
              <label key={c.id} className="flex items-center gap-2">
                <input type="checkbox" name="committees" value={c.id} />
                {c.name}
              </label>
            ))}
          </div>
        </fieldset>
      )}
      <label className="text-sm">
        <span className="mb-1 block font-medium">{t("countries")}</span>
        <input name="countries" maxLength={400} placeholder={t("countriesPlaceholder")} className={input} />
      </label>
      <label className="text-sm">
        <span className="mb-1 block font-medium">{t("experience")}</span>
        <textarea name="experience" rows={3} maxLength={600} className={input} />
      </label>
      <input name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" className="hidden" />
      {state.error && <p className="text-sm text-red-600" role="alert">{t(`error_${state.error}`)}</p>}
      <Submit />
      <p className="text-xs text-neutral-600 dark:text-neutral-400">
        {t("privacy")}{" "}
        {t.rich("agree", {
          terms: (chunks) => <Link href="/terms" className="underline underline-offset-2">{chunks}</Link>,
          privacy: (chunks) => <Link href="/privacy" className="underline underline-offset-2">{chunks}</Link>,
        })}
      </p>
    </form>
  );
}
