"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState } from "react";

/** Delegates and chairs who got a code type it here. */
export function JoinCode() {
  const t = useTranslations("landing");
  const router = useRouter();
  const [code, setCode] = useState("");
  const clean = code.trim().replace(/^.*\/join\//, "");
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (clean) router.push(`/join/${encodeURIComponent(clean)}`);
      }}
      className="flex w-full max-w-sm gap-2"
    >
      <label htmlFor="join-code" className="sr-only">
        {t("joinLabel")}
      </label>
      <input
        id="join-code"
        value={code}
        onChange={(e) => setCode(e.target.value)}
        placeholder={t("joinPlaceholder")}
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
        className="min-h-11 flex-1 rounded-lg border border-neutral-300 bg-white px-3 text-sm placeholder:text-neutral-500 dark:placeholder:text-neutral-400 dark:border-neutral-700 dark:bg-white/5"
      />
      <button type="submit" disabled={!clean} className="min-h-11 rounded-lg border border-neutral-300 px-3 text-sm font-medium hover:bg-neutral-100 active:scale-[0.98] disabled:opacity-40 dark:border-neutral-700 dark:hover:bg-white/5">
        {t("joinGo")}
      </button>
    </form>
  );
}
