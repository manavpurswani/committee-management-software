import { describe, expect, it } from "vitest";
import { DEFAULT_MOTION_ORDER, normalizeRules, quorumNeeded, rankMotions, tallyVote, votesToPass } from "@/lib/rules";
import { formatClock, secondsLeft } from "@/lib/clock";

describe("rules of procedure", () => {
  it("fills defaults for an empty rules object", () => {
    const r = normalizeRules({});
    expect(r.quorum).toBe(0.5);
    expect(r.simpleMajority).toBe(0.5);
    expect(r.substantiveMajority).toBeCloseTo(2 / 3);
    expect(r.motionOrder).toEqual(DEFAULT_MOTION_ORDER);
  });

  it("ignores out-of-range numbers", () => {
    const r = normalizeRules({ quorum: 2, simple_majority: -1 });
    expect(r.quorum).toBe(0.5);
    expect(r.simpleMajority).toBe(0.5);
  });

  it("keeps a conference's motion order first and the rest after", () => {
    const r = normalizeRules({ motion_order: ["unmoderated_caucus", "moderated_caucus"] });
    expect(r.motionOrder.slice(0, 2)).toEqual(["unmoderated_caucus", "moderated_caucus"]);
    expect(r.motionOrder).toHaveLength(DEFAULT_MOTION_ORDER.length);
  });

  it("counts quorum as more than half by default, or a share when set", () => {
    const r = normalizeRules({});
    expect(quorumNeeded(20, r)).toBe(11);
    expect(quorumNeeded(21, r)).toBe(11);
    expect(quorumNeeded(0, r)).toBe(0);
    expect(quorumNeeded(20, normalizeRules({ quorum: 0.25 }))).toBe(5);
  });

  it("uses two thirds for resolutions and a simple majority for procedure", () => {
    const r = normalizeRules({});
    expect(votesToPass("vote_on_resolution", 30, r)).toBe(20);
    expect(votesToPass("moderated_caucus", 30, r)).toBe(16);
    expect(votesToPass("moderated_caucus", 0, r)).toBe(1);
  });

  it("ranks the most disruptive motion first, then the earliest", () => {
    const r = normalizeRules({});
    const ranked = rankMotions(
      [
        { motion_type: "moderated_caucus", created_at: "2026-01-01T10:00:00Z" },
        { motion_type: "unmoderated_caucus", created_at: "2026-01-01T10:01:00Z" },
        { motion_type: "moderated_caucus", created_at: "2026-01-01T09:59:00Z" },
      ],
      r,
    );
    expect(ranked.map((m) => m.motion_type)).toEqual(["unmoderated_caucus", "moderated_caucus", "moderated_caucus"]);
    expect(ranked[1].created_at).toBe("2026-01-01T09:59:00Z");
  });
});

describe("clock", () => {
  const start = "2026-01-01T10:00:00.000Z";
  const t = (s: number) => new Date(start).getTime() + s * 1000;

  it("counts down from the shared start", () => {
    expect(secondsLeft(start, 60, null, t(15))).toBe(45);
    expect(secondsLeft(start, 60, null, t(90))).toBe(0);
  });

  it("freezes while paused", () => {
    const paused = new Date(t(20)).toISOString();
    expect(secondsLeft(start, 60, paused, t(50))).toBe(40);
  });

  it("formats minutes and seconds", () => {
    expect(formatClock(605)).toBe("10:05");
    expect(formatClock(9)).toBe("0:09");
  });
});

describe("tallyVote", () => {
  it("ignores abstentions when the base is those voting", () => {
    const r = normalizeRules({});
    const t = tallyVote("vote_on_resolution", { for: 8, against: 4, abstain: 6 }, 18, r);
    expect(t.base).toBe(12);
    expect(t.needed).toBe(8);
    expect(t.passes).toBe(true);
  });

  it("counts every delegation present when the base is present", () => {
    const r = normalizeRules({ majority_base: "present" });
    const t = tallyVote("vote_on_resolution", { for: 8, against: 4, abstain: 6 }, 18, r);
    expect(t.base).toBe(18);
    expect(t.needed).toBe(12);
    expect(t.passes).toBe(false);
  });

  it("a procedural simple majority needs more than half", () => {
    const r = normalizeRules({});
    expect(tallyVote("moderated_caucus", { for: 5, against: 5, abstain: 0 }, 10, r).passes).toBe(false);
    expect(tallyVote("moderated_caucus", { for: 6, against: 5, abstain: 0 }, 11, r).passes).toBe(true);
  });

  it("an empty vote never passes", () => {
    expect(tallyVote("open_gsl", { for: 0, against: 0, abstain: 0 }, 0, normalizeRules({})).passes).toBe(false);
  });
});
