// Starting points for a conference's rules of procedure. Each preset copies
// the numbers from the family's published rules; the secretariat can change
// any of them afterwards. Checked against these sources on 2026-12-27:
// - UNA-USA: unausa.org rules of procedure page (archived 2018-11-18 on the
//   Wayback Machine): quorum one-third of registered delegates; procedural
//   decisions by simple majority of delegations present; resolutions and
//   amendments need a simple majority, "fifty percent of the members present
//   during the last roll call, plus one".
// - THIMUN: Revised Rules of Procedure (Jan 2006, ed. Oct 2006,
//   foundation.thimun.org): a committee may open with one quarter of members
//   present; committee decisions by a majority of members present and voting;
//   abstainers count as not voting. (In the General Assembly plenary, draft
//   resolutions need two thirds; Dais committees use the committee rule.)
// - Harvard WorldMUN: worldmun.org/rules-of-procedure: open with one quarter
//   of members; a draft resolution needs a simple majority of members voting;
//   abstainers count as not voting.
// - NMUN: Rules of Procedure (2026, nmun.org): open with one third of
//   members; decisions by a simple majority of members present and voting;
//   "present and voting" forfeits abstaining on substantive votes.
import type { Rules } from "@/lib/rules";

export type PresetId = "una_usa" | "thimun" | "worldmun" | "nmun";

export interface Preset {
  id: PresetId;
  quorum: number;
  simpleMajority: number;
  substantiveMajority: number;
  majorityBase: Rules["majorityBase"];
  source: string;
}

export const PRESETS: Preset[] = [
  {
    id: "una_usa",
    quorum: 1 / 3,
    simpleMajority: 0.5,
    substantiveMajority: 0.5,
    majorityBase: "present",
    source: "https://web.archive.org/web/20181118150741/http://www.unausa.org/global-classrooms-model-un/how-to-participate/model-un-preparation/rules-of-procedure",
  },
  {
    id: "thimun",
    quorum: 0.25,
    simpleMajority: 0.5,
    substantiveMajority: 0.5,
    majorityBase: "voting",
    source: "https://foundation.thimun.org/wp-content/uploads/2021/09/Rules_of_Procedure_revised.pdf",
  },
  {
    id: "worldmun",
    quorum: 0.25,
    simpleMajority: 0.5,
    substantiveMajority: 0.5,
    majorityBase: "voting",
    source: "https://www.worldmun.org/rules-of-procedure",
  },
  {
    id: "nmun",
    quorum: 1 / 3,
    simpleMajority: 0.5,
    substantiveMajority: 0.5,
    majorityBase: "voting",
    source: "https://www.nmun.org/assets/documents/nmun-rules.pdf",
  },
];

/** The preset whose numbers match these rules exactly, if any. */
export function matchingPreset(r: Pick<Rules, "quorum" | "simpleMajority" | "substantiveMajority" | "majorityBase" | "preset">): PresetId | null {
  const close = (a: number, b: number) => Math.abs(a - b) < 0.001;
  const named = PRESETS.find((p) => p.id === r.preset);
  const fits = (p: Preset) =>
    close(p.quorum, r.quorum) && close(p.simpleMajority, r.simpleMajority) && close(p.substantiveMajority, r.substantiveMajority) && p.majorityBase === r.majorityBase;
  if (named && fits(named)) return named.id;
  return PRESETS.find(fits)?.id ?? null;
}
