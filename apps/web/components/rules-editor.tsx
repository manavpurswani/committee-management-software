"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, Panel } from "@/components/floor/ui";
import { PRESETS, matchingPreset, type PresetId } from "@/lib/rule-presets";
import { DEFAULT_MOTION_ORDER, quorumNeeded, votesToPass, type Rules } from "@/lib/rules";
import { createClient } from "@/lib/supabase/client";
import type { MotionType } from "@/lib/supabase/database.types";

const pct = (share: number) => Math.round(share * 1000) / 10;

/** Pick a rules family as a starting point, then adjust quorum, majorities and motion order. */
export function RulesEditor({ conferenceId, rules, exampleSize }: { conferenceId: string; rules: Rules; exampleSize: number }) {
  const t = useTranslations("rules");
  const tm = useTranslations("motions");
  const router = useRouter();
  const [quorum, setQuorum] = useState(pct(rules.quorum));
  const [simple, setSimple] = useState(pct(rules.simpleMajority));
  const [substantive, setSubstantive] = useState(pct(rules.substantiveMajority));
  const [base, setBase] = useState<Rules["majorityBase"]>(rules.majorityBase);
  const [order, setOrder] = useState<MotionType[]>(rules.motionOrder);
  const [status, setStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");

  const current = { quorum: quorum / 100, simpleMajority: simple / 100, substantiveMajority: substantive / 100, majorityBase: base, motionOrder: order, preset: rules.preset };
  const preset = matchingPreset(current);
  const valid = [quorum, simple, substantive].every((v) => v > 0 && v <= 100);

  function choose(id: PresetId) {
    const p = PRESETS.find((x) => x.id === id)!;
    setQuorum(pct(p.quorum));
    setSimple(pct(p.simpleMajority));
    setSubstantive(pct(p.substantiveMajority));
    setBase(p.majorityBase);
    setStatus("idle");
  }

  function move(i: number, d: -1 | 1) {
    const j = i + d;
    if (j < 0 || j >= order.length) return;
    const next = [...order];
    [next[i], next[j]] = [next[j], next[i]];
    setOrder(next);
    setStatus("idle");
  }

  async function save() {
    if (!valid) return;
    setStatus("saving");
    const { error } = await createClient()
      .from("conferences")
      .update({
        rules: {
          quorum: quorum / 100,
          simple_majority: simple / 100,
          substantive_majority: substantive / 100,
          majority_base: base,
          motion_order: order,
          ...(preset ? { preset } : {}),
        },
      })
      .eq("id", conferenceId);
    setStatus(error ? "error" : "saved");
    if (!error) router.refresh();
  }

  // A worked example the secretariat can sanity-check against their own rulebook.
  const n = exampleSize;
  const open = quorumNeeded(n, current);
  const resolution =
    base === "voting"
      ? substantive / 100 === 0.5
        ? t("exampleMoreYes")
        : t("exampleShareOfVoting", { share: substantive })
      : t("examplePresent", { needed: votesToPass("vote_on_resolution", n, current), n });

  const number = "min-h-11 w-24 rounded-lg border border-neutral-300 bg-white px-3 text-sm tabular-nums dark:border-neutral-700 dark:bg-white/5";

  return (
    <div className="flex flex-col gap-6">
      <Panel title={t("startFrom")} id="presets">
        <p className="mb-3 text-sm text-neutral-600 dark:text-neutral-400">{t("startFromHelp")}</p>
        <div role="radiogroup" aria-label={t("startFrom")} className="grid gap-2 sm:grid-cols-2">
          {PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              role="radio"
              aria-checked={preset === p.id}
              onClick={() => choose(p.id)}
              className={`min-h-11 rounded-lg border p-3 text-left text-sm ${
                preset === p.id
                  ? "border-accent bg-accent/10 ring-1 ring-accent"
                  : "border-neutral-300 hover:bg-neutral-100 dark:border-neutral-700 dark:hover:bg-white/5"
              }`}
            >
              <span className="block font-semibold text-neutral-900 dark:text-neutral-100">{t(`preset_${p.id}`)}</span>
              <span className="mt-0.5 block text-neutral-600 dark:text-neutral-400">{t(`preset_${p.id}_summary`)}</span>
            </button>
          ))}
        </div>
        <p className="mt-3 text-xs text-neutral-500">
          {preset ? t("presetSource") : t("custom")}{" "}
          {preset && (
            <a href={PRESETS.find((p) => p.id === preset)!.source} className="underline underline-offset-2" target="_blank" rel="noreferrer">
              {t("readRules")}
            </a>
          )}
        </p>
      </Panel>

      <Panel title={t("numbers")} id="numbers">
        <div className="grid gap-4 sm:grid-cols-3">
          {(
            [
              ["quorum", quorum, setQuorum],
              ["procedural", simple, setSimple],
              ["substantive", substantive, setSubstantive],
            ] as const
          ).map(([key, value, set]) => (
            <div key={key} className="flex flex-col gap-1 text-sm">
              <label htmlFor={`rule-${key}`} className="font-medium text-neutral-900 dark:text-neutral-100">
                {t(key)}
              </label>
              <span className="flex items-center gap-1.5">
                <input
                  id={`rule-${key}`}
                  aria-describedby={`rule-${key}-help`}
                  type="number"
                  min={1}
                  max={100}
                  step={0.1}
                  value={value}
                  onChange={(e) => {
                    set(Number(e.target.value));
                    setStatus("idle");
                  }}
                  className={number}
                />
                <span aria-hidden="true">%</span>
              </span>
              <span id={`rule-${key}-help`} className="text-xs text-neutral-500">
                {t(`${key}Help`)}
              </span>
            </div>
          ))}
        </div>

        <fieldset className="mt-5">
          <legend className="text-sm font-medium text-neutral-900 dark:text-neutral-100">{t("base")}</legend>
          <div className="mt-2 flex flex-col gap-2">
            {(["voting", "present"] as const).map((b) => (
              <label key={b} className="flex min-h-11 items-start gap-2 text-sm">
                <input
                  type="radio"
                  name="base"
                  checked={base === b}
                  onChange={() => {
                    setBase(b);
                    setStatus("idle");
                  }}
                  className="mt-1"
                />
                <span>
                  <span className="block text-neutral-900 dark:text-neutral-100">{t(`base_${b}`)}</span>
                  <span className="block text-xs text-neutral-500">{t(`base_${b}_help`)}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        <div className="mt-5 rounded-lg bg-neutral-100 p-3 text-sm dark:bg-white/5" aria-live="polite">
          <p className="font-medium text-neutral-900 dark:text-neutral-100">{t("exampleTitle", { n })}</p>
          <ul className="mt-1 list-disc pl-5 text-neutral-700 dark:text-neutral-300">
            <li>{t("exampleOpen", { open, n })}</li>
            <li>{resolution}</li>
          </ul>
        </div>
      </Panel>

      <Panel title={t("order")} id="order" action={<Button size="sm" variant="ghost" onClick={() => setOrder(DEFAULT_MOTION_ORDER)}>{t("resetOrder")}</Button>}>
        <p className="mb-2 text-sm text-neutral-600 dark:text-neutral-400">{t("orderHelp")}</p>
        <ol className="divide-y divide-neutral-200 text-sm dark:divide-neutral-800">
          {order.map((m, i) => (
            <li key={m} className="flex min-h-11 items-center gap-2">
              <span className="w-6 text-right tabular-nums text-neutral-500">{i + 1}</span>
              <span className="flex-1">{tm(`type_${m}`)}</span>
              <Button size="sm" variant="ghost" aria-label={t("moveUp", { motion: tm(`type_${m}`) })} onClick={() => move(i, -1)} disabled={i === 0}>
                ↑
              </Button>
              <Button size="sm" variant="ghost" aria-label={t("moveDown", { motion: tm(`type_${m}`) })} onClick={() => move(i, 1)} disabled={i === order.length - 1}>
                ↓
              </Button>
            </li>
          ))}
        </ol>
      </Panel>

      <div className="sticky bottom-0 flex items-center gap-3 border-t border-neutral-200 bg-[var(--background)] py-3 dark:border-neutral-800">
        <Button variant="primary" onClick={save} disabled={!valid || status === "saving"}>
          {status === "saving" ? t("saving") : t("save")}
        </Button>
        <p role="status" className="text-sm">
          {status === "saved" && <span className="text-live">{t("saved")}</span>}
          {status === "error" && <span className="text-danger">{t("error")}</span>}
          {!valid && <span className="text-danger">{t("invalid")}</span>}
        </p>
      </div>
    </div>
  );
}
