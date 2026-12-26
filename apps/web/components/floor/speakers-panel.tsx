"use client";

import { useTranslations } from "next-intl";
import { useId, useState } from "react";
import { addSpeaker, giveFloor, moveSpeaker, withdrawSpeaker } from "@/lib/floor/actions";
import { listTypeFor, type FloorData } from "@/lib/floor/types";
import { useFloorAction } from "./use-floor-action";
import { Button, Panel, inputClass } from "./ui";

/**
 * The chair's speakers list. Delegations are added by name, the way a chair
 * writes down raised placards; delegates on phones can also add themselves.
 */
export function SpeakersPanel({ data }: { data: FloorData }) {
  const t = useTranslations("floor");
  const { run, busy, error } = useFloorAction();
  const listId = useId();
  const [name, setName] = useState("");

  const listType = listTypeFor(data.session?.mode);
  const waiting = data.speakers.filter((s) => s.status === "waiting");
  const queued = new Set(waiting.map((s) => s.delegation));
  const suggestions = data.delegations.map((d) => d.name).filter((n) => !queued.has(n));


  async function handleAdd(event: React.FormEvent) {
    event.preventDefault();
    const value = name.trim();
    if (!value || !data.session || !listType) return;
    // Match a seat regardless of case, so "france" becomes "France".
    const seat = data.delegations.find((d) => d.name.toLowerCase() === value.toLowerCase())?.name ?? value;
    // Clear at once so the chair can type the next placard while this one saves.
    setName("");
    const res = await run(() => addSpeaker(data.committee.id, data.session!, listType, seat));
    if (res.error) setName((current) => current || value);
  }

  if (!listType) {
    return (
      <Panel title={t("speakersTitle")} id="speakers">
        <p className="text-sm text-neutral-600 dark:text-neutral-400">{t("speakersClosed")}</p>
      </Panel>
    );
  }

  return (
    <Panel
      id="speakers"
      title={listType === "gsl" ? t("speakersTitle") : t("caucusSpeakersTitle")}
      action={<span className="tabular text-xs text-neutral-500">{t("waitingCount", { count: waiting.length })}</span>}
    >
      <form onSubmit={handleAdd} className="mb-3 flex gap-2">
        <label className="sr-only" htmlFor={`${listId}-add`}>
          {t("addDelegation")}
        </label>
        <input
          id={`${listId}-add`}
          list={`${listId}-seats`}
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={t("addDelegationPlaceholder")}
          autoComplete="off"
          maxLength={120}
          className={inputClass}
        />
        <datalist id={`${listId}-seats`}>
          {suggestions.map((n) => (
            <option key={n} value={n} />
          ))}
        </datalist>
        <Button type="submit" variant="primary" disabled={!name.trim()}>
          {t("add")}
        </Button>
      </form>
      {error && (
        <p role="alert" className="mb-2 text-sm text-danger">
          {error}
        </p>
      )}

      {waiting.length === 0 ? (
        <p className="rounded-lg border border-dashed border-neutral-300 p-4 text-center text-sm text-neutral-500 dark:border-neutral-700">
          {t("listEmpty")}
        </p>
      ) : (
        <ol className="flex flex-col divide-y divide-neutral-200 dark:divide-neutral-800" aria-label={t("speakersTitle")}>
          {waiting.map((s, i) => (
            <li key={s.id} className="group flex items-center gap-2 py-1.5">
              <span className="tabular w-6 shrink-0 text-right text-xs text-neutral-400">{i + 1}</span>
              <span className="min-w-0 flex-1 truncate font-medium">{s.delegation}</span>
              <div className="flex shrink-0 items-center">
                <Button size="sm" variant="ghost" onClick={() => run(() => giveFloor(s.id))} disabled={busy} aria-label={t("giveFloorTo", { delegation: s.delegation })}>
                  {t("giveFloor")}
                </Button>
                <Button size="sm" variant="ghost" onClick={() => run(() => moveSpeaker(waiting, i, -1))} disabled={busy || i === 0} aria-label={t("moveUp", { delegation: s.delegation })}>
                  <span aria-hidden>↑</span>
                </Button>
                <Button size="sm" variant="ghost" onClick={() => run(() => moveSpeaker(waiting, i, 1))} disabled={busy || i === waiting.length - 1} aria-label={t("moveDown", { delegation: s.delegation })}>
                  <span aria-hidden>↓</span>
                </Button>
                <Button size="sm" variant="danger" onClick={() => run(() => withdrawSpeaker(s.id))} disabled={busy} aria-label={t("remove", { delegation: s.delegation })}>
                  <span aria-hidden>×</span>
                </Button>
              </div>
            </li>
          ))}
        </ol>
      )}
    </Panel>
  );
}
