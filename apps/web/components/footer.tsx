"use client";

import { useTranslations } from "next-intl";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LanguageSwitcher } from "@/components/language-switcher";

/** Site footer. Hidden on the committee floor and the room display, which fill the screen. */
export function Footer() {
  const t = useTranslations("footer");
  const pathname = usePathname();
  if (pathname.startsWith("/committee/")) return null;
  return (
    <footer className="flex flex-wrap items-center justify-between gap-4 border-t border-neutral-200 px-6 py-4 text-sm text-neutral-600 dark:border-neutral-800 dark:text-neutral-400">
      <Link href="/" className="font-display text-base font-semibold text-neutral-900 dark:text-neutral-100">
        Dais
      </Link>
      <nav aria-label={t("label")} className="flex flex-wrap items-center gap-4">
        <Link href="/account" className="hover:underline">
          {t("account")}
        </Link>
        <Link href="/privacy" className="hover:underline">
          {t("privacy")}
        </Link>
        <Link href="/terms" className="hover:underline">
          {t("terms")}
        </Link>
        <a href="https://github.com/manavpurswani/committee-management-software" className="hover:underline">
          {t("source")}
        </a>
        <LanguageSwitcher />
      </nav>
    </footer>
  );
}
