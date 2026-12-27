import { readFile } from "node:fs/promises";
import path from "node:path";
import { getLocale, getTranslations } from "next-intl/server";
import { renderMarkdown } from "./markdown";

export async function LegalPage({ file }: { file: "privacy" | "terms" }) {
  const [source, locale, t] = await Promise.all([
    readFile(path.join(process.cwd(), "content/legal", `${file}.md`), "utf8"),
    getLocale(),
    getTranslations("legal"),
  ]);
  return (
    <main className="mx-auto max-w-3xl px-6 py-12 text-[15px] leading-relaxed text-neutral-700 dark:text-neutral-300">
      {locale !== "en" && (
        <p lang={locale} className="mb-8 rounded-lg border border-neutral-200 bg-neutral-100 px-4 py-3 text-sm dark:border-neutral-800 dark:bg-neutral-900">
          {t("englishOnly")}
        </p>
      )}
      <article lang="en">{renderMarkdown(source)}</article>
    </main>
  );
}
