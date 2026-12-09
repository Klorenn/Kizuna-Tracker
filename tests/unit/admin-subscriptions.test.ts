import { describe, expect, it } from "vitest";
import {
  ENTITLEMENT_STATUSES,
  ENTITLEMENT_STATUS_LABEL,
  LIST_CAP,
  hitCap,
  parseStatusFilter,
  withUsernames,
} from "@/lib/admin/subscriptions";

describe("parseStatusFilter", () => {
  it("accepts a known status", () => {
    expect(parseStatusFilter({ status: "grace_period" })).toBe("grace_period");
  });
  it("falls back to null for unknown or missing values", () => {
    expect(parseStatusFilter({ status: "x" })).toBeNull();
    expect(parseStatusFilter({})).toBeNull();
  });
  it("uses the first value of an array", () => {
    expect(parseStatusFilter({ status: ["expired", "active"] })).toBe("expired");
  });
});

describe("withUsernames", () => {
  it("attaches usernames, null when missing, preserving order", () => {
    const out = withUsernames([{ user_id: "a" }, { user_id: "b" }], [{ id: "a", username: "pau" }]);
    expect(out.map((r) => r.username)).toEqual(["pau", null]);
    expect(out.map((r) => r.user_id)).toEqual(["a", "b"]);
  });
});

describe("labels", () => {
  it("covers every status", () => {
    for (const s of ENTITLEMENT_STATUSES) expect(ENTITLEMENT_STATUS_LABEL[s]).toBeTruthy();
    expect(ENTITLEMENT_STATUS_LABEL.grace_period).toBe("Periodo de gracia");
  });
});

describe("hitCap", () => {
  it("caps lists at 200 and flags only full lists", () => {
    expect(LIST_CAP).toBe(200);
    expect(hitCap(new Array(200).fill(0))).toBe(true);
    expect(hitCap(new Array(199).fill(0))).toBe(false);
  });
});
