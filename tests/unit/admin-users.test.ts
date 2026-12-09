import { describe, expect, it } from "vitest";
import { ACCOUNT_STATE_LABEL, accountState, isUuid, normalizeSearchQuery } from "@/lib/admin/users";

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
