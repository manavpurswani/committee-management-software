import { getTranslations } from "next-intl/server";
import { ConferenceNav } from "@/components/conference-nav";
import { requireConferenceAccess } from "@/lib/auth/current-org";

export default async function ConferenceLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { conference } = await requireConferenceAccess(id);
  const t = await getTranslations("conferences");

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6 px-6 py-16">
      <div className="flex items-center gap-3">
        <h1 className="font-display text-3xl font-semibold text-neutral-900 dark:text-neutral-100">{conference.name}</h1>
        {conference.status === "archived" && (
          <span className="rounded-full border border-neutral-300 px-2 py-0.5 text-xs font-medium uppercase tracking-wide text-neutral-500 dark:border-neutral-700">
            {t("archivedBadge")}
          </span>
        )}
      </div>
      <ConferenceNav conferenceId={id} />
      {children}
    </div>
  );
}
