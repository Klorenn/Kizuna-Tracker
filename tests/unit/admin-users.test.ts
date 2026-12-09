import { describe, expect, it } from "vitest";
import { ACCOUNT_STATE_LABEL, accountState, detailOutcome, isUuid, normalizeSearchQuery, pageCount, parsePage } from "@/lib/admin/users";

describe("isUuid", () => {
  it("accepts a uuid", () => expect(isUuid("33333333-3333-4333-8333-333333333333")).toBe(true));
  it("rejects garbage", () => {
    expect(isUuid("1 or 1=1")).toBe(false);
    expect(isUuid(null)).toBe(false);
  });
});

describe("normalizeSearchQuery", () => {
  it("trims", () => expect(normalizeSearchQuery("  ana ")).toBe("ana"));
  it("rejects too short", () => expect(normalizeSearchQuery("a")).toBeNull());
  it("takes the first array value", () => expect(normalizeSearchQuery(["pau", "x"])).toBe("pau"));
  it("rejects over 100 chars", () => expect(normalizeSearchQuery("a".repeat(101))).toBeNull());
  it("accepts exactly 100", () => expect(normalizeSearchQuery("a".repeat(100))).toBe("a".repeat(100)));
  it("rejects undefined", () => expect(normalizeSearchQuery(undefined)).toBeNull());
});

describe("accountState", () => {
  const now = Date.parse("2026-12-09T00:00:00Z");
  it("eliminada wins even with a future ban", () =>
    expect(accountState({ bannedUntil: "2027-01-01T00:00:00Z", deletedAt: "2026-12-01T00:00:00Z" }, now)).toBe("eliminada"));
  it("suspendida on future ban", () =>
    expect(accountState({ bannedUntil: "2027-01-01T00:00:00Z", deletedAt: null }, now)).toBe("suspendida"));
  it("activa on past ban", () =>
    expect(accountState({ bannedUntil: "2026-01-01T00:00:00Z", deletedAt: null }, now)).toBe("activa"));
  it("activa with no ban", () => expect(accountState({ bannedUntil: null, deletedAt: null }, now)).toBe("activa"));
  it("labels", () => expect(ACCOUNT_STATE_LABEL).toEqual({ activa: "Activa", suspendida: "Suspendida", eliminada: "Eliminada" }));
});

describe("detailOutcome", () => {
  const nf = { status: 404, code: "user_not_found" };
  const user = { id: "u" };
  const prof = { username: "a" };
  it("missing auth user (404) and no profile -> not_found", () =>
    expect(detailOutcome({ authError: nf, authUser: null, profileError: null, profile: null })).toBe("not_found"));
  it("user_not_found code alone -> not_found", () =>
    expect(detailOutcome({ authError: { code: "user_not_found" }, authUser: null, profileError: null, profile: null })).toBe("not_found"));
  it("auth 500 -> failed", () =>
    expect(detailOutcome({ authError: { status: 500 }, authUser: null, profileError: null, profile: null })).toBe("failed"));
  it("profile error -> failed", () =>
    expect(detailOutcome({ authError: null, authUser: user, profileError: { message: "x" }, profile: null })).toBe("failed"));
  it("both present -> ok", () =>
    expect(detailOutcome({ authError: null, authUser: user, profileError: null, profile: prof })).toBe("ok"));
  it("auth 404 but profile present -> failed", () =>
    expect(detailOutcome({ authError: nf, authUser: null, profileError: null, profile: prof })).toBe("failed"));
  it("auth user without profile -> ok", () =>
    expect(detailOutcome({ authError: null, authUser: user, profileError: null, profile: null })).toBe("ok"));
  it("nothing anywhere, no errors -> not_found", () =>
    expect(detailOutcome({ authError: null, authUser: null, profileError: null, profile: null })).toBe("not_found"));
});

describe("parsePage", () => {
  it("defaults to 1", () => {
    expect(parsePage(undefined)).toBe(1);
    expect(parsePage("")).toBe(1);
    expect(parsePage(null)).toBe(1);
  });
  it("reads a positive integer", () => expect(parsePage("3")).toBe(3));
  it("takes the first of repeated params", () => expect(parsePage(["4", "9"])).toBe(4));
  it("rejects zero, negatives, decimals and junk", () => {
    expect(parsePage("0")).toBe(1);
    expect(parsePage("-2")).toBe(1);
    expect(parsePage("2.5")).toBe(1);
    expect(parsePage("2abc")).toBe(1);
    expect(parsePage("1e3")).toBe(1);
  });
  it("caps absurd pages", () => {
    expect(parsePage("10000")).toBe(10000);
    expect(parsePage("10001")).toBe(10000);
    expect(parsePage("99999999999999999999")).toBe(10000);
  });
});

describe("pageCount", () => {
  it("is at least 1", () => expect(pageCount(0, 25)).toBe(1));
  it("rounds up", () => {
    expect(pageCount(25, 25)).toBe(1);
    expect(pageCount(26, 25)).toBe(2);
  });
});
