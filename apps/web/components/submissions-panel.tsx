"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type { Database, SubmissionKind, SubmissionStatus } from "@/lib/supabase/database.types";

export type Submission = Database["public"]["Tables"]["submissions"]["Row"] & {
  authorName: string | null;
};

const KINDS: SubmissionKind[] = ["working_paper", "draft_resolution", "amendment"];

const STATUS_STYLE: Record<SubmissionStatus, string> = {
  submitted: "bg-neutral-100 text-neutral-700 dark:bg-neutral-800 dark:text-neutral-300",
  returned: "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300",
  approved: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300",
  introduced: "bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-300",
};

const list = (s: string) =>
  s
    .split(/[,\n]/)
    .map((x) => x.trim())
    .filter(Boolean)
    .slice(0, 60);

/**
 * Working papers, draft resolutions and amendments. Delegates write and
 * submit them; the chair approves (everyone can then read them), returns
 * them with a comment, or marks them introduced to the floor.
 */
export function SubmissionsPanel({
  committeeId,
  currentUserId,
  submissions,
  isChair,
  canSubmit,
  myDelegation,
}: {
  committeeId: string;
  currentUserId: string;
  submissions: Submission[];
  isChair: boolean;
  canSubmit: boolean;
  myDelegation: string | null;
}) {
  const t = useTranslations("submissions");
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Submission | null>(null);
  const [kind, setKind] = useState<SubmissionKind>("working_paper");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [link, setLink] = useState("");
  const [sponsors, setSponsors] = useState(myDelegation ?? "");
  const [signatories, setSignatories] = useState("");
  const [comment, setComment] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [viewing, setViewing] = useState<string | null>(null);

  function startEdit(s: Submission | null) {
    setEditing(s);
    setKind(s?.kind ?? "working_paper");
    setTitle(s?.title ?? "");
    setBody(s?.body ?? "");
    setLink(s?.link ?? "");
    setSponsors(s ? s.sponsors.join(", ") : myDelegation ?? "");
    setSignatories(s ? s.signatories.join(", ") : "");
    setOpen(true);
  }

  async function save() {
    setError(null);
    if (link && !/^https:\/\//.test(link)) return setError(t("linkHttps"));
    const supabase = createClient();
    const fields = { kind, title: title.trim(), body: body.trim() || null, link: link.trim() || null, sponsors: list(sponsors), signatories: list(signatories), status: "submitted" as const, updated_at: new Date().toISOString() };
    const { error: e } = editing
      ? await supabase.from("submissions").update(fields).eq("id", editing.id)
      : await supabase.from("submissions").insert({ ...fields, committee_id: committeeId, submitted_by: currentUserId });
    if (e) return setError(t("saveFailed"));
    setOpen(false);
    router.refresh();
  }

  async function review(id: string, status: SubmissionStatus) {
    const supabase = createClient();
    await supabase.from("submissions").update({ status, chair_comment: comment[id]?.trim() || null, updated_at: new Date().toISOString() }).eq("id", id);
    router.refresh();
  }

  const input = "w-full rounded border border-neutral-300 bg-transparent px-2 py-1.5 text-sm dark:border-neutral-700";

  return (
    <section className="rounded-lg border border-neutral-200 p-4 dark:border-neutral-800">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">{t("title")}</h2>
        {canSubmit && !open && (
          <button type="button" onClick={() => startEdit(null)} className="rounded bg-neutral-900 px-3 py-1.5 text-sm font-medium text-white dark:bg-white dark:text-neutral-900">
            {t("new")}
          </button>
        )}
      </div>

      {open && (
        <form
          className="mb-4 space-y-2 rounded border border-neutral-200 p-3 dark:border-neutral-800"
          onSubmit={(e) => {
            e.preventDefault();
            if (title.trim()) void save();
          }}
        >
          <div className="grid gap-2 sm:grid-cols-[10rem_1fr]">
            <select value={kind} onChange={(e) => setKind(e.target.value as SubmissionKind)} className={input} aria-label={t("kind")}>
              {KINDS.map((k) => (
                <option key={k} value={k}>
                  {t(`kind_${k}`)}
                </option>
              ))}
            </select>
            <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder={t("titlePlaceholder")} aria-label={t("titlePlaceholder")} className={input} />
          </div>
          <textarea value={body} onChange={(e) => setBody(e.target.value)} rows={8} placeholder={t("bodyPlaceholder")} aria-label={t("bodyPlaceholder")} className={`${input} font-serif`} />
          <input value={link} onChange={(e) => setLink(e.target.value)} placeholder={t("linkPlaceholder")} aria-label={t("linkPlaceholder")} className={input} />
          <div className="grid gap-2 sm:grid-cols-2">
            <input value={sponsors} onChange={(e) => setSponsors(e.target.value)} placeholder={t("sponsors")} aria-label={t("sponsors")} className={input} />
            <input value={signatories} onChange={(e) => setSignatories(e.target.value)} placeholder={t("signatories")} aria-label={t("signatories")} className={input} />
          </div>
          <p className="text-xs text-neutral-500">{t("listHint")}</p>
          {error && <p className="text-sm text-red-600">{error}</p>}
          <div className="flex gap-2">
            <button type="submit" disabled={!title.trim()} className="rounded bg-neutral-900 px-3 py-1.5 text-sm font-medium text-white disabled:opacity-50 dark:bg-white dark:text-neutral-900">
              {editing ? t("resubmit") : t("submit")}
            </button>
            <button type="button" onClick={() => setOpen(false)} className="rounded border border-neutral-300 px-3 py-1.5 text-sm dark:border-neutral-700">
              {t("cancel")}
            </button>
          </div>
        </form>
      )}

      {submissions.length === 0 ? (
        <p className="text-sm text-neutral-500">{isChair ? t("emptyChair") : t("empty")}</p>
      ) : (
        <ul className="space-y-2">
          {submissions.map((s) => (
            <li key={s.id} className="rounded border border-neutral-200 p-3 text-sm dark:border-neutral-800">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-medium">{s.title}</span>
                <span className="text-xs text-neutral-500">{t(`kind_${s.kind}`)}</span>
                <span className={`rounded px-1.5 text-xs ${STATUS_STYLE[s.status]}`}>{t(`status_${s.status}`)}</span>
              </div>
              <p className="mt-1 text-xs text-neutral-500">
                {t("sponsoredBy", { sponsors: s.sponsors.join(", ") || s.authorName || "?" })}
                {s.signatories.length > 0 && ` · ${t("signedBy", { count: s.signatories.length })}`}
              </p>
              {s.chair_comment && <p className="mt-1 rounded bg-neutral-100 px-2 py-1 text-xs dark:bg-neutral-800">{t("chairSays", { comment: s.chair_comment })}</p>}
              <div className="mt-2 flex flex-wrap gap-3 text-xs">
                {(s.body || s.link) && (
                  <button type="button" className="underline" onClick={() => setViewing(viewing === s.id ? null : s.id)}>
                    {viewing === s.id ? t("hide") : t("read")}
                  </button>
                )}
                {s.submitted_by === currentUserId && (s.status === "submitted" || s.status === "returned") && (
                  <button type="button" className="underline" onClick={() => startEdit(s)}>
                    {t("edit")}
                  </button>
                )}
              </div>
              {viewing === s.id && (
                <div className="mt-2 rounded bg-neutral-50 p-3 dark:bg-neutral-900">
                  {s.body && <p className="whitespace-pre-wrap font-serif">{s.body}</p>}
                  {s.link && (
                    <a href={s.link} target="_blank" rel="noopener noreferrer" className="mt-2 block break-all text-xs underline">
                      {s.link}
                    </a>
                  )}
                </div>
              )}
              {isChair && (
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <input value={comment[s.id] ?? ""} onChange={(e) => setComment({ ...comment, [s.id]: e.target.value })} placeholder={t("commentPlaceholder")} aria-label={t("commentPlaceholder")} className="min-w-40 flex-1 rounded border border-neutral-300 bg-transparent px-2 py-1 text-xs dark:border-neutral-700" />
                  <button type="button" onClick={() => review(s.id, "approved")} className="rounded border border-neutral-300 px-2 py-1 text-xs dark:border-neutral-700">
                    {t("approve")}
                  </button>
                  <button type="button" onClick={() => review(s.id, "returned")} className="rounded border border-neutral-300 px-2 py-1 text-xs dark:border-neutral-700">
                    {t("return")}
                  </button>
                  <button type="button" onClick={() => review(s.id, "introduced")} className="rounded border border-neutral-300 px-2 py-1 text-xs dark:border-neutral-700">
                    {t("introduce")}
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
