"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type { Database } from "@/lib/supabase/database.types";

export type Note = Database["public"]["Tables"]["notes"]["Row"] & {
  fromName: string | null;
  toName: string | null;
};

export interface NoteRecipient {
  userId: string;
  label: string;
}

/**
 * Notes between delegates, or to the chair. Chairs see every note in the
 * committee (the floor is transparent, as at most conferences) and can hold
 * one back from its recipient.
 */
export function NotesPanel({
  committeeId,
  currentUserId,
  notes,
  recipients,
  isChair,
}: {
  committeeId: string;
  currentUserId: string;
  notes: Note[];
  recipients: NoteRecipient[];
  isChair: boolean;
}) {
  const t = useTranslations("notes");
  const router = useRouter();
  const [to, setTo] = useState<string>("chair");
  const [body, setBody] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function send() {
    setBusy(true);
    setError(null);
    const supabase = createClient();
    const { error: insertError } = await supabase.from("notes").insert({
      committee_id: committeeId,
      from_user_id: currentUserId,
      to_user_id: to === "chair" ? null : to,
      body: body.trim(),
    });
    setBusy(false);
    if (insertError) return setError(t("sendFailed"));
    setBody("");
    router.refresh();
  }

  async function setStatus(noteId: string, status: "sent" | "held") {
    const supabase = createClient();
    await supabase.from("notes").update({ status }).eq("id", noteId);
    router.refresh();
  }

  const shown = notes.slice(0, isChair ? 50 : 30);

  return (
    <section className="rounded-lg border border-neutral-200 p-4 dark:border-neutral-800">
      <h2 className="mb-3 text-lg font-semibold">{t("title")}</h2>
      {!isChair && (
        <form
          className="mb-4 space-y-2"
          onSubmit={(event) => {
            event.preventDefault();
            if (body.trim()) void send();
          }}
        >
          <label className="block text-sm">
            <span className="mb-1 block font-medium">{t("to")}</span>
            <select value={to} onChange={(e) => setTo(e.target.value)} className="w-full rounded border border-neutral-300 bg-transparent px-2 py-1.5 dark:border-neutral-700">
              <option value="chair">{t("toChair")}</option>
              {recipients
                .filter((r) => r.userId !== currentUserId)
                .map((r) => (
                  <option key={r.userId} value={r.userId}>
                    {r.label}
                  </option>
                ))}
            </select>
          </label>
          <textarea
            value={body}
            onChange={(e) => setBody(e.target.value.slice(0, 600))}
            rows={3}
            placeholder={t("placeholder")}
            aria-label={t("placeholder")}
            className="w-full rounded border border-neutral-300 bg-transparent px-2 py-1.5 text-sm dark:border-neutral-700"
          />
          <div className="flex items-center justify-between text-xs text-neutral-500">
            <span>{t("chairCanRead")}</span>
            <span className="tabular-nums">{body.length}/600</span>
          </div>
          {error && <p className="text-sm text-red-600">{error}</p>}
          <button type="submit" disabled={busy || !body.trim()} className="rounded bg-neutral-900 px-3 py-1.5 text-sm font-medium text-white disabled:opacity-50 dark:bg-white dark:text-neutral-900">
            {t("send")}
          </button>
        </form>
      )}
      {shown.length === 0 ? (
        <p className="text-sm text-neutral-500">{t("empty")}</p>
      ) : (
        <ul className="space-y-2">
          {shown.map((note) => {
            const mine = note.from_user_id === currentUserId;
            return (
              <li key={note.id} className="rounded border border-neutral-200 p-2.5 text-sm dark:border-neutral-800">
                <p className="mb-1 text-xs text-neutral-500">
                  {mine ? t("youTo", { to: note.toName ?? t("toChair") }) : t("fromTo", { from: note.fromName ?? "?", to: note.toName ?? t("toChair") })}
                  {note.status === "held" && <span className="ml-2 rounded bg-amber-100 px-1.5 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300">{t("held")}</span>}
                </p>
                <p className="whitespace-pre-wrap">{note.body}</p>
                {isChair && note.to_user_id && (
                  <button type="button" onClick={() => setStatus(note.id, note.status === "held" ? "sent" : "held")} className="mt-1.5 text-xs text-neutral-500 underline">
                    {note.status === "held" ? t("release") : t("hold")}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
