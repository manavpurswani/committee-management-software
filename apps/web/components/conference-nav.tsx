"use client";

import { useTranslations } from "next-intl";
import Link from "next/link";
import { usePathname } from "next/navigation";

export function ConferenceNav({ conferenceId }: { conferenceId: string }) {
  const t = useTranslations("conferences");
  const pathname = usePathname();
  const base = `/admin/conferences/${conferenceId}`;

  // In the order a secretariat sets a conference up, then what they use on the day.
  const tabs = [
    { href: base, label: t("tabSetup") },
    { href: `${base}/committees`, label: t("tabCommittees") },
    { href: `${base}/matrix`, label: t("tabMatrix") },
    { href: `${base}/rules`, label: t("tabRules") },
    { href: `${base}/roster`, label: t("tabRoster") },
    { href: `${base}/registrations`, label: t("tabRegistrationOnly") },
    { href: `${base}/rooms`, label: t("tabRooms") },
    { href: `${base}/schedule`, label: t("tabSchedule") },
    { href: `${base}/dashboard`, label: t("tabDashboard") },
    { href: `${base}/announcements`, label: t("tabAnnouncements") },
    { href: `${base}/awards`, label: t("tabAwards") },
  ];

  return (
    <nav className="flex gap-1 overflow-x-auto border-b border-neutral-200 dark:border-neutral-800">
      {tabs.map((tab) => {
        const isActive = tab.href === base ? pathname === base : pathname.startsWith(tab.href);
        return (
          <Link
            key={tab.href}
            href={tab.href}
            className={`whitespace-nowrap border-b-2 px-3 py-2 text-sm font-medium ${
              isActive
                ? "border-neutral-900 text-neutral-900 dark:border-white dark:text-white"
                : "border-transparent text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-300"
            }`}
          >
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}
