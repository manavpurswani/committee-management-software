import { getTranslations } from "next-intl/server";
import { requireConferenceAccess } from "@/lib/auth/current-org";

export default async function AwardsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase } = await requireConferenceAccess(id);
  const t = await getTranslations("awardsAdmin");

  const { data: committees } = await supabase.from("committees").select("id, name").eq("conference_id", id).order("created_at");
  const ids = (committees ?? []).map((c) => c.id);
  const [{ data: awards }, { data: feedback }] = await Promise.all([
    ids.length ? supabase.from("awards").select("*").in("committee_id", ids).order("created_at") : Promise.resolve({ data: [] }),
    // Through a function that leaves out who wrote each answer.
    supabase.rpc("conference_feedback", { p_conference: id }),
  ]);
  const userIds = Array.from(new Set((awards ?? []).map((a) => a.user_id).filter((u): u is string => Boolean(u))));
  const { data: users } = userIds.length ? await supabase.from("users").select("id, display_name").in("id", userIds) : { data: [] as { id: string; display_name: string }[] };
  const name = (uid: string | null) => users?.find((u) => u.id === uid)?.display_name ?? "";

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <p className="max-w-2xl text-sm text-neutral-600 dark:text-neutral-400">{t("intro")}</p>
        <a href={`/api/export/conference?conferenceId=${id}&kind=awards`} download className="inline-flex min-h-11 items-center rounded-lg border border-neutral-300 bg-white px-3 text-sm font-medium hover:bg-neutral-100 dark:border-neutral-700 dark:bg-white/5 dark:hover:bg-white/10">
          {t("downloadAwards")}
        </a>
      </div>
      <p className="-mt-3 text-xs text-neutral-600 dark:text-neutral-400">{t("downloadAwardsHelp")}</p>
      {(committees ?? []).map((c) => {
        const mine = (awards ?? []).filter((a) => a.committee_id === c.id);
        const fb = (feedback ?? []).filter((f) => f.committee_id === c.id);
        const avg = (about: string) => {
          const xs = fb.filter((f) => f.about === about).map((f) => f.rating);
          return xs.length ? `${(xs.reduce((a, b) => a + b, 0) / xs.length).toFixed(1)} (${xs.length})` : "-";
        };
        return (
          <section key={c.id} className="rounded-lg border border-neutral-200 p-4 dark:border-neutral-800">
            <h2 className="mb-2 text-lg font-semibold">{c.name}</h2>
            <h3 className="text-sm font-semibold text-neutral-700 dark:text-neutral-300">{t("awards")}</h3>
            {mine.length === 0 ? (
              <p className="mb-3 text-sm text-neutral-500">{t("noAwards")}</p>
            ) : (
              <ul className="mb-3 space-y-1 text-sm">
                {mine.map((a) => (
                  <li key={a.id}>
                    <span className="font-medium">{a.title}</span>: {a.delegation ?? ""} {name(a.user_id) && `(${name(a.user_id)})`}
                    {a.citation && <span className="block text-xs text-neutral-500">{a.citation}</span>}
                  </li>
                ))}
              </ul>
            )}
            <h3 className="text-sm font-semibold uppercase text-neutral-500">{t("feedback")}</h3>
            <p className="text-sm tabular-nums">
              {t("averages", { chair: avg("chair"), committee: avg("committee"), conference: avg("conference") })}
            </p>
            {fb.filter((f) => f.comment).length > 0 && (
              <ul className="mt-2 space-y-1 text-sm">
                {fb
                  .filter((f) => f.comment)
                  .map((f, i) => (
                    <li key={i} className="rounded bg-neutral-50 px-2 py-1 dark:bg-neutral-900">
                      <span className="text-xs text-neutral-500">
                        {t(`about_${f.about}`)} · {"★".repeat(f.rating)}
                      </span>
                      <span className="block">{f.comment}</span>
                    </li>
                  ))}
              </ul>
            )}
          </section>
        );
      })}
    </div>
  );
}
