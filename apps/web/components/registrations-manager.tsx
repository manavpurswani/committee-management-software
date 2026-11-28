"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { DEFAULT_MOTION_ORDER, type Rules } from "@/lib/rules";
import { createClient } from "@/lib/supabase/client";
import type { Database, MotionType } from "@/lib/supabase/database.types";

type Registration = Database["public"]["Tables"]["registrations"]["Row"];

interface Settings {
  registrationOpen: boolean;
  registrationNote: string;
  awardsPublished: boolean;
  rules: Rules;
}

/**
 * Registration (open/close, the public link, assigning sign-ups to a
 * committee and country) and the conference's rules of procedure.
 * Assigning creates a roster invite for the delegate's email: they join the
 * committee the first time they sign in with it.
 */
export function RegistrationsManager({
  conferenceId,
  conferenceName,
  registerUrl,
  settings,
  registrations,
  committees,
}: {
  conferenceId: string;
  conferenceName: string;
  registerUrl: string;
  settings: Settings;
  registrations: Registration[];
  committees: { id: string; name: string; freeDelegations: string[] }[];
}) {
  const t = useTranslations("registrations");
  const tm = useTranslations("motions");
  const router = useRouter();
  const [note, setNote] = useState(settings.registrationNote);
  const [quorum, setQuorum] = useState(Math.round(settings.rules.quorum * 100));
  const [simple, setSimple] = useState(Math.round(settings.rules.simpleMajority * 100));
  const [substantive, setSubstantive] = useState(Math.round(settings.rules.substantiveMajority * 1000) / 10);
  const [order, setOrder] = useState<MotionType[]>(settings.rules.motionOrder);
  const [choice, setChoice] = useState<Record<string, { committee: string; delegation: string }>>({});
  const [msg, setMsg] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const input = "rounded border border-neutral-300 bg-transparent px-2 py-1.5 text-sm dark:border-neutral-700";
  const committeeName = (cid: string | null) => committees.find((c) => c.id === cid)?.name ?? "";

  async function saveConference(patch: Database["public"]["Tables"]["conferences"]["Update"], ok: string) {
    const { error } = await createClient().from("conferences").update(patch).eq("id", conferenceId);
    setMsg(error ? t("failed") : ok);
    router.refresh();
  }

  function move(i: number, d: -1 | 1) {
    const next = [...order];
    const j = i + d;
    if (j < 0 || j >= next.length) return;
    [next[i], next[j]] = [next[j], next[i]];
    setOrder(next);
  }

  async function assign(r: Registration) {
    const c = choice[r.id];
    if (!c?.committee || !c.delegation) return;
    const supabase = createClient();
    const { error: inviteError } = await supabase.from("invites").insert({ committee_id: c.committee, email: r.email, role: "delegate", delegation: c.delegation });
    if (inviteError) return setMsg(t("failed"));
    await supabase.from("registrations").update({ status: "assigned", assigned_committee_id: c.committee, assigned_delegation: c.delegation }).eq("id", r.id);
    setMsg(t("assigned", { name: r.name, delegation: c.delegation }));
    router.refresh();
  }

  async function decline(r: Registration) {
    await createClient().from("registrations").update({ status: "declined" }).eq("id", r.id);
    router.refresh();
  }

  const pending = registrations.filter((r) => r.status === "pending");
  const done = registrations.filter((r) => r.status !== "pending");

  return (
    <div className="flex flex-col gap-6">
      <section className="rounded-lg border border-neutral-200 p-4 dark:border-neutral-800">
        <h2 className="mb-2 text-lg font-semibold">{t("registrationTitle")}</h2>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={settings.registrationOpen} onChange={(e) => saveConference({ registration_open: e.target.checked }, e.target.checked ? t("opened") : t("closed"))} />
          {t("open", { conference: conferenceName })}
        </label>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <input readOnly value={registerUrl} aria-label={t("link")} className={`${input} min-w-0 flex-1`} onFocus={(e) => e.target.select()} />
          <button
            type="button"
            className={input}
            onClick={async () => {
              await navigator.clipboard.writeText(registerUrl);
              setCopied(true);
              setTimeout(() => setCopied(false), 2000);
            }}
          >
            {copied ? t("copied") : t("copy")}
          </button>
        </div>
        <label className="mt-3 block text-sm">
          <span className="mb-1 block font-medium">{t("note")}</span>
          <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} className={`${input} w-full`} />
        </label>
        <button type="button" className={`${input} mt-2`} onClick={() => saveConference({ registration_note: note.trim() || null }, t("saved"))}>
          {t("saveNote")}
        </button>
      </section>

      <section className="rounded-lg border border-neutral-200 p-4 dark:border-neutral-800">
        <h2 className="mb-2 text-lg font-semibold">{t("pendingTitle", { count: pending.length })}</h2>
        {pending.length === 0 ? (
          <p className="text-sm text-neutral-500">{t("noPending")}</p>
        ) : (
          <ul className="space-y-3">
            {pending.map((r) => {
              const c = choice[r.id] ?? { committee: r.committee_preferences[0] ?? "", delegation: "" };
              const free = committees.find((x) => x.id === c.committee)?.freeDelegations ?? [];
              return (
                <li key={r.id} className="rounded border border-neutral-200 p-3 text-sm dark:border-neutral-800">
                  <p className="font-medium">
                    {r.name} <span className="font-normal text-neutral-500">· {r.email}{r.school ? ` · ${r.school}` : ""}</span>
                  </p>
                  <p className="text-xs text-neutral-500">
                    {t("prefers", { committees: r.committee_preferences.map(committeeName).filter(Boolean).join(", ") || "-", countries: r.delegation_preferences || "-" })}
                  </p>
                  {r.experience && <p className="text-xs text-neutral-500">{r.experience}</p>}
                  <div className="mt-2 flex flex-wrap gap-2">
                    <select aria-label={t("committee")} value={c.committee} onChange={(e) => setChoice({ ...choice, [r.id]: { committee: e.target.value, delegation: "" } })} className={input}>
                      <option value="">{t("committee")}</option>
                      {committees.map((x) => (
                        <option key={x.id} value={x.id}>
                          {x.name}
                        </option>
                      ))}
                    </select>
                    <select aria-label={t("delegation")} value={c.delegation} onChange={(e) => setChoice({ ...choice, [r.id]: { ...c, delegation: e.target.value } })} className={input} disabled={!c.committee}>
                      <option value="">{free.length ? t("delegation") : t("noFreeDelegations")}</option>
                      {free.map((d) => (
                        <option key={d}>{d}</option>
                      ))}
                    </select>
                    <button type="button" disabled={!c.committee || !c.delegation} onClick={() => assign(r)} className="rounded bg-neutral-900 px-3 py-1.5 text-sm font-medium text-white disabled:opacity-50 dark:bg-white dark:text-neutral-900">
                      {t("assign")}
                    </button>
                    <button type="button" onClick={() => decline(r)} className="text-xs text-neutral-500 underline">
                      {t("decline")}
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        {done.length > 0 && (
          <details className="mt-3 text-sm">
            <summary className="cursor-pointer text-neutral-500">{t("doneTitle", { count: done.length })}</summary>
            <ul className="mt-2 space-y-1">
              {done.map((r) => (
                <li key={r.id}>
                  {r.name}: {r.status === "assigned" ? `${committeeName(r.assigned_committee_id)}, ${r.assigned_delegation}` : t("declined")}
                </li>
              ))}
            </ul>
          </details>
        )}
      </section>

      <section className="rounded-lg border border-neutral-200 p-4 dark:border-neutral-800">
        <h2 className="mb-2 text-lg font-semibold">{t("rulesTitle")}</h2>
        <div className="grid gap-3 sm:grid-cols-3">
          {[
            [t("quorum"), quorum, setQuorum],
            [t("simpleMajority"), simple, setSimple],
            [t("substantiveMajority"), substantive, setSubstantive],
          ].map(([label, value, set]) => (
            <label key={label as string} className="text-sm">
              <span className="mb-1 block font-medium">{label as string}</span>
              <span className="flex items-center gap-1">
                <input type="number" min={1} max={100} step={0.1} value={value as number} onChange={(e) => (set as (n: number) => void)(Number(e.target.value))} className={`${input} w-24 tabular-nums`} />%
              </span>
            </label>
          ))}
        </div>
        <p className="mb-1 mt-4 text-sm font-medium">{t("motionOrder")}</p>
        <ol className="space-y-1 text-sm">
          {order.map((m, i) => (
            <li key={m} className="flex items-center gap-2">
              <span className="w-6 text-right tabular-nums text-neutral-500">{i + 1}</span>
              <span className="flex-1">{tm(`type_${m}`)}</span>
              <button type="button" aria-label={t("moveUp")} onClick={() => move(i, -1)} disabled={i === 0} className="px-1 disabled:opacity-30">
                ↑
              </button>
              <button type="button" aria-label={t("moveDown")} onClick={() => move(i, 1)} disabled={i === order.length - 1} className="px-1 disabled:opacity-30">
                ↓
              </button>
            </li>
          ))}
        </ol>
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            className="rounded bg-neutral-900 px-3 py-1.5 text-sm font-medium text-white dark:bg-white dark:text-neutral-900"
            onClick={() =>
              saveConference(
                { rules: { quorum: quorum / 100, simple_majority: simple / 100, substantive_majority: substantive / 100, motion_order: order } },
                t("rulesSaved"),
              )
            }
          >
            {t("saveRules")}
          </button>
          <button type="button" className={input} onClick={() => setOrder(DEFAULT_MOTION_ORDER)}>
            {t("resetOrder")}
          </button>
        </div>
      </section>

      <section className="rounded-lg border border-neutral-200 p-4 dark:border-neutral-800">
        <h2 className="mb-2 text-lg font-semibold">{t("awardsTitle")}</h2>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={settings.awardsPublished} onChange={(e) => saveConference({ awards_published: e.target.checked }, t("saved"))} />
          {t("publishAwards")}
        </label>
      </section>

      {msg && <p className="text-sm" role="status">{msg}</p>}
    </div>
  );
}
