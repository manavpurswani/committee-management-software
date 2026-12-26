"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { closeVote, recordVote } from "@/lib/floor/actions";
import type { FloorData } from "@/lib/floor/types";
import { tallyVote } from "@/lib/rules";
import type { VoteValue } from "@/lib/supabase/database.types";
import { MotionDetail } from "./motions-panel";
import { useFloorAction } from "./use-floor-action";
import { Button, Chip, Panel } from "./ui";

type Method = "devices" | "placards" | "roll_call";

/**
 * The open vote, from the chair's side. Three ways to count, because rooms
 * differ: delegates voting on their phones, the chair counting raised
 * placards, or a roll call by delegation.
 */
export function VotePanel({ data }: { data: FloorData }) {
  const t = useTranslations("floor");
  const tm = useTranslations("motions");
  const { run, busy, error } = useFloorAction();
  const motion = data.activeVote!;
  const substantive = motion.type === "vote_on_resolution" || motion.type === "vote_on_amendment";
  const [method, setMethod] = useState<Method>("devices");
  const [placards, setPlacards] = useState({ for: 0, against: 0, abstain: 0 });

  const present = data.delegations.filter((d) => d.present);
  const recorded = { for: 0, against: 0, abstain: 0 };
  for (const v of data.votes) recorded[v.value] += 1;
  const counts = method === "placards" ? placards : recorded;
  const tally = tallyVote(motion.type, counts, present.length, data.rules);
  const voteOf = (delegation: string) => data.votes.find((v) => v.delegation === delegation)?.value ?? null;


  const rule = substantive
    ? t("ruleSubstantive", { share: Math.round(data.rules.substantiveMajority * 100) })
    : t("ruleProcedural");
  const base = data.rules.majorityBase === "present" ? t("basePresent") : t("baseVoting");

  return (
    <Panel id="vote" className="border-accent/40" title={t("voteOpenTitle")} action={<Chip tone="accent">{tm(`type_${motion.type}`)}</Chip>}>
      <p className="text-sm text-neutral-600 dark:text-neutral-400">
        {motion.delegation ? t("movedByName", { delegation: motion.delegation }) : null}
      </p>
      <MotionDetail motion={motion} />

      <div role="tablist" aria-label={t("countMethod")} className="mt-3 inline-flex rounded-lg bg-neutral-100 p-1 dark:bg-white/5">
        {(["devices", "placards", "roll_call"] as Method[]).map((m) => (
          <button
            key={m}
            role="tab"
            type="button"
            aria-selected={method === m}
            onClick={() => setMethod(m)}
            className={`min-h-9 rounded-md px-3 text-sm font-medium ${method === m ? "bg-white shadow-sm dark:bg-neutral-800" : "text-neutral-600 dark:text-neutral-400"}`}
          >
            {t(`method_${m}`)}
          </button>
        ))}
      </div>

      {method === "placards" && (
        <div className="mt-3 grid grid-cols-3 gap-2">
          {(["for", "against", "abstain"] as VoteValue[]).map((k) =>
            k === "abstain" && !substantive ? (
              <span key={k} />
            ) : (
              <label key={k} className="flex flex-col gap-1 text-xs text-neutral-600 dark:text-neutral-400">
                {t(`vote_${k}`)}
                <input
                  type="number"
                  min={0}
                  max={500}
                  inputMode="numeric"
                  value={placards[k]}
                  onChange={(e) => setPlacards({ ...placards, [k]: Math.max(0, Number(e.target.value) || 0) })}
                  className="tabular min-h-12 rounded-lg border border-neutral-300 bg-white px-3 text-2xl font-semibold dark:border-neutral-700 dark:bg-white/5"
                />
              </label>
            )
          )}
        </div>
      )}

      {method === "roll_call" && (
        <ul className="mt-3 flex max-h-72 flex-col divide-y divide-neutral-200 overflow-y-auto dark:divide-neutral-800" aria-label={t("method_roll_call")}>
          {(present.length ? present : data.delegations).map((d) => {
            const current = voteOf(d.name);
            return (
              <li key={d.name} className="flex items-center justify-between gap-2 py-1">
                <span className="min-w-0 truncate text-sm font-medium">{d.name}</span>
                <div className="flex gap-1" role="group" aria-label={d.name}>
                  {(["for", "against", "abstain"] as VoteValue[])
                    .filter((v) => substantive || v !== "abstain")
                    .filter((v) => !(v === "abstain" && d.presentAndVoting))
                    .map((v) => (
                      <Button
                        key={v}
                        size="sm"
                        variant={current === v ? "primary" : "ghost"}
                        aria-pressed={current === v}
                        disabled={busy}
                        onClick={() => run(() => recordVote(motion.id, d.name, current === v ? null : v))}
                      >
                        {t(`voteShort_${v}`)}
                      </Button>
                    ))}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <div className="mt-4 grid grid-cols-3 gap-2 text-center">
        {(["for", "against", "abstain"] as VoteValue[]).map((k) => (
          <div key={k} className="rounded-lg bg-neutral-100/80 py-2 dark:bg-white/5">
            <div className="tabular text-3xl font-semibold">{counts[k]}</div>
            <div className="text-xs text-neutral-500">{t(`vote_${k}`)}</div>
          </div>
        ))}
      </div>
      <p className="mt-3 text-sm text-neutral-600 dark:text-neutral-400">
        {rule} {base}
      </p>
      <p className="mt-1 text-lg font-semibold" aria-live="polite">
        <span className={tally.passes ? "text-live" : "text-danger"}>{tally.passes ? t("wouldPass") : t("wouldFail")}</span>{" "}
        <span className="tabular text-sm font-normal text-neutral-500">{t("neededOf", { needed: tally.needed, base: tally.base })}</span>
      </p>
      {error && (
        <p role="alert" className="mt-2 text-sm text-danger">
          {error}
        </p>
      )}
      <Button
        variant="primary"
        size="lg"
        className="mt-3 w-full"
        disabled={busy}
        onClick={() =>
          run(() =>
            closeVote(motion, data.session!.id, data.me.userId, { for: counts.for, against: counts.against, abstain: counts.abstain, needed: tally.needed, voting: tally.base, method }, tally.passes)
          )
        }
      >
        {t("closeVoteAnnounce", { result: tally.passes ? t("result_passed") : t("result_failed") })}
      </Button>
    </Panel>
  );
}
