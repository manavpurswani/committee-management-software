import { getImageProps } from "next/image";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { SetupChecklist } from "@/components/setup-checklist";
import { SmoothScroll } from "@/components/smooth-scroll";
import { FloorDemo } from "./floor-demo";
import { JoinCode } from "./join-code";
import { DemoMotion, PauseDemos } from "./motion-pref";
import { VoteDemo } from "./vote-demo";

const REPO = "https://github.com/manavpurswani/committee-management-software";

const primary =
  "inline-flex min-h-11 items-center justify-center rounded-lg bg-accent px-4 text-sm font-semibold text-accent-ink hover:bg-accent/90 active:scale-[0.98]";

function Row({ title, body, children, flip = false, id }: { title: string; body: string; children: React.ReactNode; flip?: boolean; id: string }) {
  return (
    <section aria-labelledby={id} className="grid items-center gap-8 md:grid-cols-2 md:gap-12">
      <div className={flip ? "md:order-2" : ""}>
        <h2 id={id} className="font-display text-3xl font-semibold text-balance text-neutral-900 dark:text-neutral-100">
          {title}
        </h2>
        <p className="mt-3 max-w-md text-base leading-relaxed text-neutral-700 dark:text-neutral-300">{body}</p>
      </div>
      <div className={flip ? "md:order-1" : ""}>{children}</div>
    </section>
  );
}

/** A real screenshot of the app, in the visitor's colour scheme. */
function Shot({ name, alt, width, height, sizes }: { name: string; alt: string; width: number; height: number; sizes: string }) {
  const common = { alt, width, height, sizes };
  const { props: { srcSet: dark } } = getImageProps({ ...common, src: `/product/${name}-dark.png` });
  const { props: light } = getImageProps({ ...common, src: `/product/${name}.png` });
  return (
    <picture>
      <source media="(prefers-color-scheme: dark)" srcSet={dark} sizes={sizes} />
      {/* eslint-disable-next-line jsx-a11y/alt-text */}
      <img {...light} className="h-auto w-full" />
    </picture>
  );
}

/** The public front page: what Dais does, shown with the same screens the app uses. */
export async function Landing() {
  const t = await getTranslations("landing");
  const trust = ["trust1", "trust2", "trust3", "trust4", "trust5", "trust6"] as const;

  return (
    <DemoMotion>
      <SmoothScroll />
      <header className="mx-auto flex max-w-6xl items-center justify-between px-5 py-4">
        <span className="font-display text-xl font-semibold text-neutral-900 dark:text-neutral-100">Dais</span>
        <nav className="flex items-center gap-1">
          <PauseDemos />
          <Link href="/sign-in" className="inline-flex min-h-11 items-center rounded-lg px-3 text-sm font-medium text-neutral-800 hover:bg-neutral-200/60 dark:text-neutral-200 dark:hover:bg-white/10">
            {t("signIn")}
          </Link>
        </nav>
      </header>

      <main>
        {/* Hero: the pitch on top, the product working right under it, both in the first screen. */}
        <section aria-labelledby="hero-title" className="mx-auto max-w-6xl px-5 pb-16 pt-6 lg:pb-24 lg:pt-12">
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)] lg:items-end lg:gap-12">
            <h1 id="hero-title" className="font-display text-[2.125rem] font-semibold leading-[1.08] text-balance text-neutral-900 sm:text-5xl lg:text-[3.4rem] dark:text-neutral-100">
              {t("heroTitle")}
            </h1>
            <div>
              <p className="max-w-md text-lg leading-relaxed text-neutral-700 dark:text-neutral-300">{t("heroSub")}</p>
              <div className="mt-5 flex flex-wrap items-center gap-3">
                <Link href="/sign-in?next=/admin" className={primary}>
                  {t("ctaStart")}
                </Link>
              </div>
            </div>
          </div>
          <div className="mt-10">
            <FloorDemo />
          </div>
          <div className="mt-8 flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-4">
            <p className="text-sm text-neutral-600 dark:text-neutral-400">{t("ctaHaveCode")}</p>
            <JoinCode />
          </div>
        </section>

        <div className="border-y border-neutral-200 bg-white/60 dark:border-neutral-800 dark:bg-white/[0.02]">
          <div className="mx-auto max-w-6xl space-y-20 px-5 py-20">
            <Row id="f-vote" title={t("f1Title")} body={t("f1Body")}>
              <VoteDemo />
            </Row>
            <Row id="f-phone" title={t("f2Title")} body={t("f2Body")} flip>
              <div className="mx-auto w-64 overflow-hidden rounded-[2rem] border border-neutral-300 shadow-sm dark:border-neutral-700">
                <Shot name="delegate-phone" alt={t("f2Alt")} width={780} height={1688} sizes="256px" />
              </div>
            </Row>
            <Row id="f-setup" title={t("f3Title")} body={t("f3Body")}>
              {/* The real checklist component, filled with an example conference. Not clickable here. */}
              <div inert className="select-none">
                <SetupChecklist
                  conferenceId="example"
                  state={{ committees: 4, committeesWithCountries: 4, rulesChosen: true, committeesWithChair: 2, delegates: 0, registrationOpen: false, scheduleItems: 0 }}
                />
              </div>
            </Row>
          </div>
        </div>

        <section aria-labelledby="f-chair" className="mx-auto max-w-6xl px-5 py-20">
          <div className="max-w-xl">
            <h2 id="f-chair" className="font-display text-3xl font-semibold text-balance text-neutral-900 dark:text-neutral-100">
              {t("f4Title")}
            </h2>
            <p className="mt-3 text-base leading-relaxed text-neutral-700 dark:text-neutral-300">{t("f4Body")}</p>
            <ul className="mt-4 flex flex-wrap gap-2" aria-label={t("presetsLabel")}>
              {["UNA-USA", "THIMUN", "WorldMUN", "NMUN"].map((p) => (
                <li key={p} className="rounded-full border border-neutral-300 px-3 py-1 text-sm text-neutral-800 dark:border-neutral-700 dark:text-neutral-200">
                  {p}
                </li>
              ))}
            </ul>
          </div>
          <div className="mt-10 overflow-hidden rounded-2xl border border-neutral-200 shadow-sm dark:border-neutral-800">
            <Shot name="chair-console" alt={t("f4Alt")} width={2880} height={1800} sizes="(min-width: 1152px) 1112px, 100vw" />
          </div>
        </section>

        <section aria-labelledby="trust-title" className="border-t border-neutral-200 bg-accent/[0.06] dark:border-neutral-800">
          <div className="mx-auto grid max-w-6xl gap-10 px-5 py-20 md:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
            <div>
              <h2 id="trust-title" className="font-display text-3xl font-semibold text-balance text-neutral-900 dark:text-neutral-100">
                {t("trustTitle")}
              </h2>
              <p className="mt-3 max-w-sm text-base leading-relaxed text-neutral-700 dark:text-neutral-300">{t("trustBody")}</p>
              <p className="mt-5 flex flex-wrap gap-x-5 gap-y-2 text-sm font-medium">
                <Link href="/privacy" className="text-accent underline-offset-4 hover:underline">
                  {t("trustPrivacy")}
                </Link>
                <a href={REPO} className="text-accent underline-offset-4 hover:underline">
                  {t("trustCode")}
                </a>
              </p>
            </div>
            <ul className="grid gap-x-8 gap-y-5 sm:grid-cols-2">
              {trust.map((k) => (
                <li key={k} className="border-t border-neutral-300 pt-3 dark:border-neutral-700">
                  <p className="font-semibold text-neutral-900 dark:text-neutral-100">{t(`${k}Title`)}</p>
                  <p className="mt-1 text-sm leading-relaxed text-neutral-700 dark:text-neutral-300">{t(`${k}Body`)}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section aria-labelledby="cta-title" className="mx-auto max-w-6xl px-5 py-20 text-center">
          <h2 id="cta-title" className="font-display text-3xl font-semibold text-neutral-900 dark:text-neutral-100">
            {t("ctaTitle")}
          </h2>
          <p className="mx-auto mt-3 max-w-md text-base text-neutral-700 dark:text-neutral-300">{t("ctaBody")}</p>
          <Link href="/sign-in?next=/admin" className={`${primary} mt-6`}>
            {t("ctaStart")}
          </Link>
        </section>
      </main>
    </DemoMotion>
  );
}
