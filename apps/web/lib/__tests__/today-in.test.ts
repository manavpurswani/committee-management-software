import { describe, expect, it } from "vitest";
import { todayIn } from "../today";

describe("todayIn", () => {
  // 23:30 on 14 March in Montevideo (UTC-3) is already 15 March in UTC.
  const lateEvening = new Date("2027-03-15T02:30:00Z");

  it("uses the conference's date, not UTC's", () => {
    expect(todayIn("America/Montevideo", lateEvening)).toBe("2027-03-14");
    expect(todayIn("UTC", lateEvening)).toBe("2027-03-15");
    expect(todayIn("Asia/Tokyo", lateEvening)).toBe("2027-03-15");
  });

  it("falls back to UTC for an unknown zone", () => {
    expect(todayIn("Mars/Olympus_Mons", lateEvening)).toBe("2027-03-15");
  });
});
