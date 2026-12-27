import { describe, expect, it } from "vitest";
import { PRESETS, matchingPreset } from "@/lib/rule-presets";
import { normalizeRules, quorumNeeded, tallyVote } from "@/lib/rules";

const fromPreset = (id: string) => {
  const p = PRESETS.find((x) => x.id === id)!;
  return normalizeRules({ quorum: p.quorum, simple_majority: p.simpleMajority, substantive_majority: p.substantiveMajority, majority_base: p.majorityBase, preset: id });
};

describe("rule presets", () => {
  it("recognises a saved preset, and calls changed numbers custom", () => {
    expect(matchingPreset(fromPreset("worldmun"))).toBe("worldmun");
    expect(matchingPreset({ ...fromPreset("nmun"), substantiveMajority: 2 / 3 })).toBeNull();
  });

  it("UNA-USA: one third to open, half of those present plus one to pass", () => {
    const r = fromPreset("una_usa");
    expect(quorumNeeded(20, r)).toBe(7);
    // 9 yes, 5 no, 6 abstain with 20 present: 9 < 11, fails.
    expect(tallyVote("vote_on_resolution", { for: 9, against: 5, abstain: 6 }, 20, r).passes).toBe(false);
    expect(tallyVote("vote_on_resolution", { for: 11, against: 5, abstain: 4 }, 20, r).passes).toBe(true);
  });

  it("NMUN: abstentions don't count, so 11 yes to 10 no passes", () => {
    const r = fromPreset("nmun");
    expect(tallyVote("vote_on_resolution", { for: 11, against: 10, abstain: 173 }, 194, r).passes).toBe(true);
    expect(tallyVote("vote_on_resolution", { for: 10, against: 10, abstain: 0 }, 20, r).passes).toBe(false);
  });

  it("THIMUN and WorldMUN open debate with a quarter of the committee", () => {
    expect(quorumNeeded(20, fromPreset("thimun"))).toBe(5);
    expect(quorumNeeded(21, fromPreset("worldmun"))).toBe(6);
  });
});
