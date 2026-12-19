import { describe, expect, it } from "vitest";
import { ACTION_LABEL, barPercent, parseAdminStats, toAdminStats } from "@/lib/admin/stats";

const zeros = {
  usersTotal: 0, usersNew7d: 0, usersNew30d: 0, usersDeleted: 0, active7d: 0,
  checkinsDaily: [], subscriptions: [], plusGifted: 0, feedbackNew: 0, errors24h: 0,
};

describe("toAdminStats", () => {
  it("maps snake_case keys and zeroes the rest", () => {
    expect(
      toAdminStats({
        users_total: 5,
        checkins_daily: [{ date: "2026-12-09", count: 3 }],
        subscriptions: [{ plan: "monthly", status: "active", count: 2 }],
      }),
    ).toEqual({
      ...zeros,
      usersTotal: 5,
      checkinsDaily: [{ date: "2026-12-09", count: 3 }],
      subscriptions: [{ plan: "monthly", status: "active", count: 2 }],
    });
  });
  it("handles null", () => {
    expect(toAdminStats(null)).toEqual(zeros);
  });
  it("treats non-numeric as 0", () => {
    expect(toAdminStats({ users_total: "7" }).usersTotal).toBe(0);
  });
});

describe("barPercent", () => {
  it("computes percent", () => expect(barPercent(3, 12)).toBe(25));
  it("0 when max is 0", () => expect(barPercent(0, 0)).toBe(0));
});

describe("ACTION_LABEL", () => {
  it("labels suspend", () => expect(ACTION_LABEL.suspend).toBe("Suspendió"));
});

describe("parseAdminStats", () => {
  it("returns null for unusable input", () => {
    expect(parseAdminStats(null)).toBeNull();
    expect(parseAdminStats(undefined)).toBeNull();
    expect(parseAdminStats("x")).toBeNull();
    expect(parseAdminStats([])).toBeNull();
  });
  it("maps a valid object", () => {
    expect(parseAdminStats({ users_total: 4 })?.usersTotal).toBe(4);
  });
});

describe('ACTION_LABEL delete_habit', () => {
  it('labels habit deletion', () => expect(ACTION_LABEL.delete_habit).toBe('Eliminó un hábito'))
})

describe('ACTION_LABEL delete_checkin', () => {
  it('labels photo deletion', () => expect(ACTION_LABEL.delete_checkin).toBe('Eliminó una foto'))
})

describe('ACTION_LABEL update_settings', () => {
  it('labels a settings change', () => expect(ACTION_LABEL.update_settings).toBe('Cambió los ajustes'))
})
