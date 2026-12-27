import { useTranslations } from "next-intl";

const STEPS = ["rollCall", "speak", "motions", "vote", "notes"] as const;

/** Five plain sentences for a delegate who has never been in a committee. */
export function FirstTimeGuide({ collapsible = false }: { collapsible?: boolean }) {
  const t = useTranslations("guide");
  const list = (
    <ol className="mt-2 space-y-2 text-sm text-neutral-700 dark:text-neutral-300">
      {STEPS.map((step, i) => (
        <li key={step} className="flex gap-2">
          <span aria-hidden="true" className="tabular mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-accent/15 text-xs font-semibold text-accent">
            {i + 1}
          </span>
          <span>
            <span className="font-medium text-neutral-900 dark:text-neutral-100">{t(`${step}Title`)}</span> {t(`${step}Body`)}
          </span>
        </li>
      ))}
    </ol>
  );
  if (collapsible) {
    return (
      <details className="rounded-xl border border-neutral-200 bg-white/80 p-4 dark:border-neutral-800 dark:bg-white/[0.03]">
        <summary className="min-h-6 cursor-pointer text-sm font-semibold text-neutral-700 dark:text-neutral-300">{t("title")}</summary>
        {list}
      </details>
    );
  }
  return (
    <div className="mt-4 border-t border-neutral-200 pt-4 dark:border-neutral-800">
      <p className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">{t("title")}</p>
      {list}
    </div>
  );
}
