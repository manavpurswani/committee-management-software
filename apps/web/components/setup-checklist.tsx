import { getTranslations } from "next-intl/server";
import Link from "next/link";

export interface SetupState {
  committees: number;
  committeesWithCountries: number;
  rulesChosen: boolean;
  committeesWithChair: number;
  delegates: number;
  registrationOpen: boolean;
  scheduleItems: number;
}

type Step = { key: string; done: boolean; href: string; detail: string; optional?: boolean };

/** What's left before the conference can run, in the order to do it. */
export async function SetupChecklist({ conferenceId, state }: { conferenceId: string; state: SetupState }) {
  const t = await getTranslations("setup");
  const base = `/admin/conferences/${conferenceId}`;
  const s = state;
  const steps: Step[] = [
    { key: "committees", done: s.committees > 0, href: `${base}/committees`, detail: t("committeesDetail", { count: s.committees }) },
    {
      key: "countries",
      done: s.committees > 0 && s.committeesWithCountries === s.committees,
      href: `${base}/matrix`,
      detail: s.committees ? t("progress", { done: s.committeesWithCountries, total: s.committees }) : t("needCommittees"),
    },
    { key: "rules", done: s.rulesChosen, href: `${base}/rules`, detail: s.rulesChosen ? t("rulesDone") : t("rulesDefault") },
    {
      key: "chairs",
      done: s.committees > 0 && s.committeesWithChair === s.committees,
      href: `${base}/roster`,
      detail: s.committees ? t("progress", { done: s.committeesWithChair, total: s.committees }) : t("needCommittees"),
    },
    {
      key: "delegates",
      done: s.delegates > 0,
      href: s.registrationOpen ? `${base}/registrations` : `${base}/roster`,
      detail: t("delegatesDetail", { count: s.delegates }),
    },
    { key: "schedule", done: s.scheduleItems > 0, href: `${base}/schedule`, detail: t("scheduleDetail", { count: s.scheduleItems }), optional: true },
  ];
  const required = steps.filter((x) => !x.optional);
  const doneCount = required.filter((x) => x.done).length;
  const next = steps.find((x) => !x.done);

  return (
    <section aria-labelledby="setup-title" className="rounded-xl border border-neutral-200 bg-white/80 p-5 dark:border-neutral-800 dark:bg-white/[0.03]">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="setup-title" className="font-display text-xl font-semibold text-neutral-900 dark:text-neutral-100">
          {doneCount === required.length ? t("readyTitle") : t("title")}
        </h2>
        <p className="tabular text-sm text-neutral-600 dark:text-neutral-400">{t("count", { done: doneCount, total: required.length })}</p>
      </div>
      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-neutral-200 dark:bg-neutral-800" aria-hidden="true">
        <div className="h-full origin-left rounded-full bg-accent" style={{ transform: `scaleX(${doneCount / required.length})` }} />
      </div>
      <ol className="mt-4 divide-y divide-neutral-200 dark:divide-neutral-800">
        {steps.map((step, i) => {
          const isNext = step === next;
          return (
            <li key={step.key} className="flex items-start gap-3 py-3">
              <span
                aria-hidden="true"
                className={`tabular mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${
                  step.done ? "bg-live/15 text-live" : isNext ? "bg-accent text-accent-ink" : "bg-neutral-200 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-400"
                }`}
              >
                {step.done ? "✓" : i + 1}
              </span>
              <div className="min-w-0 flex-1">
                <p className="font-medium text-neutral-900 dark:text-neutral-100">
                  {t(`${step.key}Title`)}
                  {step.optional && <span className="ml-2 text-xs font-normal text-neutral-500">{t("optional")}</span>}
                  <span className="sr-only">{step.done ? `, ${t("done")}` : ""}</span>
                </p>
                <p className="text-sm text-neutral-600 dark:text-neutral-400">{t(`${step.key}Help`)}</p>
                <p className="tabular mt-0.5 text-xs text-neutral-500">{step.detail}</p>
              </div>
              <Link
                href={step.href}
                className={`inline-flex min-h-11 shrink-0 items-center rounded-lg px-3 text-sm font-medium ${
                  isNext ? "bg-accent text-accent-ink hover:bg-accent/90" : "text-neutral-700 hover:bg-neutral-200/60 dark:text-neutral-300 dark:hover:bg-white/10"
                }`}
              >
                {step.done ? t("edit") : t("open")}
                <span className="sr-only">: {t(`${step.key}Title`)}</span>
              </Link>
            </li>
          );
        })}
      </ol>
      {doneCount === required.length && <p className="mt-2 text-sm text-neutral-700 dark:text-neutral-300">{t("readyBody")}</p>}
    </section>
  );
}
