"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type { Database } from "@/lib/supabase/database.types";

type Announcement = Database["public"]["Tables"]["announcements"]["Row"];

// Shows both the conference-wide announcements (org-admin authored) and
// this committee's own (chair-authored) on the committee floor, for every
// role. Only chairs get the post form and a delete button, and only for
// this committee's own announcements — RLS would block deleting a
// conference-wide one from here anyway (that's the org admin's row).
export function CommitteeAnnouncements({
  committeeId,
  conferenceId,
  announcements,
  isChair,
}: {
  committeeId: string;
  conferenceId: string;
  announcements: Announcement[];
  isChair: boolean;
}) {
  const t = useTranslations("announcements");
  const router = useRouter();
  const [body, setBody] = useState("");

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    const supabase = createClient();
    const { error } = await supabase.from("announcements").insert({
      conference_id: conferenceId,
      committee_id: committeeId,
      body,
    });
    if (!error) {
      setBody("");
      router.refresh();
    }
  }

  async function handleDelete(id: string) {
    if (!window.confirm(t("confirmDelete"))) return;
    const supabase = createClient();
    await supabase.from("announcements").delete().eq("id", id);
    router.refresh();
  }

  if (announcements.length === 0 && !isChair) return null;

  return (
    <div className="flex flex-col gap-3">
      <h2 className="text-sm font-semibold text-neutral-700 dark:text-neutral-300">{t("title")}</h2>

      {announcements.length === 0 ? (
        <p className="text-sm text-neutral-500">{t("empty")}</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {announcements.map((announcement) => (
            <li
              key={announcement.id}
              className="flex items-start justify-between gap-3 rounded border border-neutral-200 p-3 text-sm dark:border-neutral-800"
            >
              <div>
                {announcement.committee_id === null && (
                  <p className="mb-1 text-xs uppercase tracking-wide text-neutral-400">
                    {t("conferenceWide")}
                  </p>
                )}
                <p>{announcement.body}</p>
              </div>
              {isChair && announcement.committee_id === committeeId && (
                <button onClick={() => handleDelete(announcement.id)} className="shrink-0 text-red-600">
                  {t("delete")}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      {isChair && (
        <form onSubmit={handleSubmit} className="flex flex-col gap-2">
          <label className="flex flex-col gap-1 text-sm">
            {t("bodyLabel")}
            <textarea
              required
              rows={2}
              value={body}
              onChange={(event) => setBody(event.target.value)}
              className="rounded border border-neutral-300 px-3 py-2 dark:border-neutral-700 dark:bg-neutral-900"
            />
          </label>
          <button
            type="submit"
            className="self-start rounded bg-neutral-900 px-3 py-2 text-sm font-medium text-white dark:bg-white dark:text-neutral-900"
          >
            {t("post")}
          </button>
        </form>
      )}
    </div>
  );
}
