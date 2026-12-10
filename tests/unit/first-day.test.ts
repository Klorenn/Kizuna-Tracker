import { describe, expect, it } from "vitest";
import { PRESETS } from "@/domain/presets";
import {
  FIRST_CHECKIN_KEY,
  QUICK_START_PRESETS,
  shouldCelebrateFirstCheckin,
  shouldShowFirstRunCard,
} from "@/lib/first-day";

describe("quick start presets", () => {
  it("are six existing presets", () => {
    expect(QUICK_START_PRESETS).toHaveLength(6);
    for (const k of QUICK_START_PRESETS) expect(PRESETS[k]).toBeDefined();
  });
});

describe("shouldCelebrateFirstCheckin", () => {
  const base = { totalCheckins: 1, todayCheckins: 1, seen: null as string | null };
  it("celebrates the account's first check-in", () => {
    expect(shouldCelebrateFirstCheckin(base)).toBe(true);
  });
  it("celebrates when every check-in so far happened today", () => {
    expect(shouldCelebrateFirstCheckin({ ...base, totalCheckins: 2, todayCheckins: 2 })).toBe(true);
  });
  it("never celebrates with no check-in", () => {
    expect(shouldCelebrateFirstCheckin({ ...base, totalCheckins: 0, todayCheckins: 0 })).toBe(false);
  });
  it("never celebrates an old account (older check-ins exist)", () => {
    expect(shouldCelebrateFirstCheckin({ ...base, totalCheckins: 5, todayCheckins: 1 })).toBe(false);
  });
  it("never twice", () => {
    expect(shouldCelebrateFirstCheckin({ ...base, seen: "1" })).toBe(false);
  });
  it("never when the count could not be read", () => {
    expect(shouldCelebrateFirstCheckin({ ...base, totalCheckins: null })).toBe(false);
  });
});

describe("shouldShowFirstRunCard", () => {
  it("hides while the quick start shows (no habits)", () => {
    expect(shouldShowFirstRunCard({ habitCount: 0, stepsLeft: true })).toBe(false);
  });
  it("shows with habits and steps left", () => {
    expect(shouldShowFirstRunCard({ habitCount: 1, stepsLeft: true })).toBe(true);
  });
  it("hides when nothing is left", () => {
    expect(shouldShowFirstRunCard({ habitCount: 1, stepsLeft: false })).toBe(false);
  });
});

it("storage key is stable", () => expect(FIRST_CHECKIN_KEY).toBe("kizuna:first-checkin-seen"));
