"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type { Database, FeedbackAbout } from "@/lib/supabase/database.types";

type Award = Database["public"]["Tables"]["awards"]["Row"];

export interface AwardCandidate {
  userId: string;
  label: string;
  delegation: string | null;
}

const ABOUT: FeedbackAbout[] = ["chair", "committee", "conference"];
const SUGGESTED = ["Best Delegate", "Outstanding Delegate", "Honorable Mention", "Best Position Paper"];

/**
 * After committee: chairs give awards; delegates give feedback on the chair,
 * the committee and the conference. Feedback goes only to the secretariat.
 */
export function WrapUpPanel({
  committeeId,
  currentUserId,
  isChair,
  awards,
  candidates,
  awardsPublished,
  feedbackGiven,
}: {
  committeeId: string;
  currentUserId: string;
  isChair: boolean;
  awards: Award[];
  candidates: AwardCandidate[];
  awardsPublished: boolean;
  feedbackGiven: FeedbackAbout[];
}) {
  const t = useTranslations("wrapUp");
  const router = useRouter();
  const [title, setTitle] = useState(SUGGESTED[0]);
  const [who, setWho] = useState("");
  const [citation, setCitation] = useState("");
  const [about, setAbout] = useState<FeedbackAbout>(ABOUT.find((a) => !feedbackGiven.includes(a)) ?? "chair");
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const input = "w-full rounded border border-neutral-300 bg-transparent px-2 py-1.5 text-sm dark:border-neutral-700";

  async function giveAward() {
    const c = candidates.find((x) => x.userId === who);
    const supabase = createClient();
    const { error } = await supabase.from("awards").insert({
      committee_id: committeeId,
      title: title.trim(),
      user_id: c?.userId ?? null,
      delegation: c?.delegation ?? null,
      citation: citation.trim() || null,
      created_by: currentUserId,
    });
    setMsg(error ? t("failed") : t("awardSaved"));
    if (!error) {
      setCitation("");
      router.refresh();
    }
  }

  async function removeAward(id: string) {
    await createClient().from("awards").delete().eq("id", id);
    router.refresh();
  }

  async function sendFeedback() {
    const { error } = await createClient().from("feedback").insert({ committee_id: committeeId, from_user_id: currentUserId, about, rating, comment: comment.trim() || null });
    setMsg(error ? t("failed") : t("feedbackSaved"));
    if (!error) {
      setComment("");
      setRating(0);
      router.refresh();
    }
  }

  const nameOf = (a: Award) => candidates.find((c) => c.userId === a.user_id)?.label ?? a.delegation ?? "?";

  return (
    <section className="rounded-lg border border-neutral-200 p-4 dark:border-neutral-800">
      <h2 className="mb-3 text-lg font-semibold">{t("title")}</h2>

      {(isChair || awardsPublished) && (
        <div className="mb-4">
          <h3 className="mb-2 text-sm font-semibold">{t("awards")}</h3>
          {awards.length === 0 ? (
            <p className="text-sm text-neutral-500">{isChair ? t("noAwardsChair") : t("noAwards")}</p>
          ) : (
            <ul className="space-y-1.5 text-sm">
              {awards.map((a) => (
                <li key={a.id} className="flex items-start justify-between gap-2 rounded border border-neutral-200 px-2.5 py-1.5 dark:border-neutral-800">
                  <span>
                    <span className="font-medium">{a.title}</span>: {nameOf(a)}
                    {a.citation && <span className="block text-xs text-neutral-500">{a.citation}</span>}
                  </span>
                  {isChair && (
                    <button type="button" onClick={() => removeAward(a.id)} className="text-xs text-neutral-500 underline">
                      {t("remove")}
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
          {isChair && !awardsPublished && <p className="mt-1 text-xs text-neutral-500">{t("privateUntilPublished")}</p>}
        </div>
      )}

      {isChair ? (
        <form
          className="space-y-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (title.trim() && who) void giveAward();
          }}
        >
          <div className="grid gap-2 sm:grid-cols-2">
            <input list="award-titles" value={title} onChange={(e) => setTitle(e.target.value)} className={input} aria-label={t("awardTitle")} />
            <datalist id="award-titles">
              {SUGGESTED.map((s) => (
                <option key={s} value={s} />
              ))}
            </datalist>
            <select value={who} onChange={(e) => setWho(e.target.value)} className={input} aria-label={t("recipient")}>
              <option value="">{t("recipient")}</option>
              {candidates.map((c) => (
                <option key={c.userId} value={c.userId}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>
          <input value={citation} onChange={(e) => setCitation(e.target.value)} placeholder={t("citation")} aria-label={t("citation")} className={input} />
          <button type="submit" disabled={!title.trim() || !who} className="rounded bg-neutral-900 px-3 py-1.5 text-sm font-medium text-white disabled:opacity-50 dark:bg-white dark:text-neutral-900">
            {t("give")}
          </button>
        </form>
      ) : feedbackGiven.length >= ABOUT.length ? (
        <p className="text-sm text-neutral-500">{t("thanks")}</p>
      ) : (
        <form
          className="space-y-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (rating) void sendFeedback();
          }}
        >
          <h3 className="text-sm font-semibold">{t("feedback")}</h3>
          <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label={t("about")}>
            {ABOUT.filter((a) => !feedbackGiven.includes(a)).map((a) => (
              <button key={a} type="button" role="radio" aria-checked={about === a} onClick={() => setAbout(a)} className={`rounded-full px-3 py-1 text-xs font-medium ${about === a ? "bg-neutral-900 text-white dark:bg-white dark:text-neutral-900" : "border border-neutral-300 dark:border-neutral-700"}`}>
                {t(`about_${a}`)}
              </button>
            ))}
          </div>
          <div className="flex gap-1" role="radiogroup" aria-label={t("rating")}>
            {[1, 2, 3, 4, 5].map((n) => (
              <button key={n} type="button" role="radio" aria-checked={rating === n} aria-label={`${n}/5`} onClick={() => setRating(n)} className={`h-9 w-9 rounded text-lg ${n <= rating ? "text-amber-500" : "text-neutral-300 dark:text-neutral-600"}`}>
                ★
              </button>
            ))}
          </div>
          <textarea value={comment} onChange={(e) => setComment(e.target.value)} rows={3} placeholder={t("commentPlaceholder")} aria-label={t("commentPlaceholder")} className={input} />
          <p className="text-xs text-neutral-500">{t("secretariatOnly")}</p>
          <button type="submit" disabled={!rating} className="rounded bg-neutral-900 px-3 py-1.5 text-sm font-medium text-white disabled:opacity-50 dark:bg-white dark:text-neutral-900">
            {t("send")}
          </button>
        </form>
      )}
      {msg && <p className="mt-2 text-sm" role="status">{msg}</p>}
    </section>
  );
}
