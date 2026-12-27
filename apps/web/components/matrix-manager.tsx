"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { P5_EN, P5_ES, UN_MEMBERS_EN, UN_MEMBERS_ES } from "@/lib/un-members";

interface CommitteeMatrix {
  id: string;
  name: string;
  /** Country names come in this language. */
  language: string;
  topics: { id: string; title: string; description: string | null; position: number }[];
  delegations: { id: string; name: string; taken: boolean }[];
}

/** Topics and the country matrix for every committee in a conference. */
export function MatrixManager({ committees }: { committees: CommitteeMatrix[] }) {
  const t = useTranslations("matrix");
  if (committees.length === 0) return <p className="text-sm text-neutral-500">{t("noCommittees")}</p>;
  return (
    <div className="flex flex-col gap-6">
      <p className="text-sm text-neutral-500">{t("intro")}</p>
      {committees.map((c) => (
        <CommitteeCard key={c.id} committee={c} />
      ))}
    </div>
  );
}

function CommitteeCard({ committee }: { committee: CommitteeMatrix }) {
  const t = useTranslations("matrix");
  const router = useRouter();
  const [topic, setTopic] = useState("");
  const [topicDesc, setTopicDesc] = useState("");
  const [countries, setCountries] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const input = "w-full rounded border border-neutral-300 bg-transparent px-2 py-1.5 text-sm dark:border-neutral-700";
  const free = committee.delegations.filter((d) => !d.taken).length;

  async function addTopic() {
    const { error } = await createClient()
      .from("committee_topics")
      .insert({ committee_id: committee.id, title: topic.trim(), description: topicDesc.trim() || null, position: committee.topics.length });
    if (error) return setMsg(t("failed"));
    setTopic("");
    setTopicDesc("");
    router.refresh();
  }

  async function addCountries() {
    const existing = new Set(committee.delegations.map((d) => d.name.toLowerCase()));
    const names = Array.from(new Set(countries.split(/[\n,;]/).map((x) => x.trim()).filter(Boolean))).filter((n) => !existing.has(n.toLowerCase()));
    if (!names.length) return setMsg(t("nothingNew"));
    const { error } = await createClient().from("delegations").insert(names.map((name) => ({ committee_id: committee.id, name })));
    if (error) return setMsg(t("failed"));
    setCountries("");
    setMsg(t("added", { count: names.length }));
    router.refresh();
  }

  async function remove(table: "committee_topics" | "delegations", rowId: string) {
    await createClient().from(table).delete().eq("id", rowId);
    router.refresh();
  }

  return (
    <section className="rounded-lg border border-neutral-200 p-4 dark:border-neutral-800">
      <h2 className="mb-3 text-lg font-semibold">{committee.name}</h2>

      <h3 className="mb-1 text-sm font-semibold text-neutral-700 dark:text-neutral-300">{t("topics")}</h3>
      <ol className="mb-2 list-decimal space-y-1 pl-5 text-sm">
        {committee.topics.map((tp) => (
          <li key={tp.id}>
            <span className="font-medium">{tp.title}</span>
            {tp.description && <span className="text-neutral-500"> · {tp.description}</span>}
            <button type="button" onClick={() => remove("committee_topics", tp.id)} className="ml-2 text-xs text-neutral-500 underline">
              {t("remove")}
            </button>
          </li>
        ))}
      </ol>
      <form
        className="mb-5 grid gap-2 sm:grid-cols-[1fr_1fr_auto]"
        onSubmit={(e) => {
          e.preventDefault();
          if (topic.trim()) void addTopic();
        }}
      >
        <input value={topic} onChange={(e) => setTopic(e.target.value)} placeholder={t("topicTitle")} aria-label={t("topicTitle")} className={input} />
        <input value={topicDesc} onChange={(e) => setTopicDesc(e.target.value)} placeholder={t("topicDescription")} aria-label={t("topicDescription")} className={input} />
        <button type="submit" disabled={!topic.trim()} className="rounded border border-neutral-300 px-3 py-1.5 text-sm disabled:opacity-50 dark:border-neutral-700">
          {t("addTopic")}
        </button>
      </form>

      <h3 className="mb-1 text-sm font-semibold text-neutral-700 dark:text-neutral-300">
        {t("countries", { total: committee.delegations.length, free })}
      </h3>
      <div className="mb-2 flex flex-wrap gap-1.5">
        {committee.delegations.map((d) => (
          <span key={d.id} className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs ${d.taken ? "bg-neutral-900 text-white dark:bg-white dark:text-neutral-900" : "border border-neutral-300 dark:border-neutral-700"}`}>
            {d.name}
            {!d.taken && (
              <button type="button" aria-label={t("removeCountry", { name: d.name })} onClick={() => remove("delegations", d.id)} className="opacity-60 hover:opacity-100">
                ×
              </button>
            )}
          </span>
        ))}
      </div>
      <form
        className="flex flex-col gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (countries.trim()) void addCountries();
        }}
      >
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="text-neutral-600 dark:text-neutral-400">{t("fillWith")}</span>
          <button
            type="button"
            onClick={() => setCountries((committee.language === "es" ? UN_MEMBERS_ES : UN_MEMBERS_EN).join("\n"))}
            className="min-h-9 rounded-lg border border-neutral-300 px-2.5 hover:bg-neutral-100 dark:border-neutral-700 dark:hover:bg-white/5"
          >
            {t("fillUn")}
          </button>
          <button
            type="button"
            onClick={() => setCountries((committee.language === "es" ? P5_ES : P5_EN).join("\n"))}
            className="min-h-9 rounded-lg border border-neutral-300 px-2.5 hover:bg-neutral-100 dark:border-neutral-700 dark:hover:bg-white/5"
          >
            {t("fillP5")}
          </button>
        </div>
        <textarea value={countries} onChange={(e) => setCountries(e.target.value)} rows={3} placeholder={t("countriesPlaceholder")} aria-label={t("countriesPlaceholder")} className={input} />
        <button type="submit" disabled={!countries.trim()} className="self-start rounded border border-neutral-300 px-3 py-1.5 text-sm disabled:opacity-50 dark:border-neutral-700">
          {t("addCountries")}
        </button>
      </form>
      {msg && <p className="mt-2 text-sm" role="status">{msg}</p>}
    </section>
  );
}
