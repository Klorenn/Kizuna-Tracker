import { describe, expect, it } from "vitest";
import { hasPlusAccess } from "@/lib/subscription-access";

describe("Plus entitlement access", () => {
  const future = "2027-01-01T00:00:00.000Z";
  const now = Date.parse("2026-12-08T00:00:00.000Z");

  it.each(["active", "canceling", "grace_period"])("allows %s until expiry", (status) => {
    expect(hasPlusAccess({ status, expires_at: future }, now)).toBe(true);
  });

  it.each(["on_hold", "paused", "expired", "revoked"])("denies %s", (status) => {
    expect(hasPlusAccess({ status, expires_at: future }, now)).toBe(false);
  });

  it("denies access after expiry and malformed expiry dates", () => {
    expect(hasPlusAccess({ status: "active", expires_at: "2026-12-01T00:00:00.000Z" }, now)).toBe(false);
    expect(hasPlusAccess({ status: "active", expires_at: "invalid" }, now)).toBe(false);
    expect(hasPlusAccess(null, now)).toBe(false);
  });
});

import { plusAccess } from "@/lib/subscription-access";

describe("Plus access with owner grants", () => {
  const now = Date.parse("2026-12-08T00:00:00.000Z");
  const future = "2027-03-01T00:00:00.000Z";
  const past = "2026-11-01T00:00:00.000Z";
  const playPlus = { status: "active", expires_at: "2027-01-01T00:00:00.000Z" };

  it("grants access from an active grant alone", () => {
    const r = plusAccess({ entitlement: null, grants: [{ expires_at: future, revoked_at: null }] }, now);
    expect(r.hasPlus).toBe(true);
    expect(r.giftedUntil).toBe(future);
  });

  it("denies an expired grant", () => {
    expect(plusAccess({ entitlement: null, grants: [{ expires_at: past, revoked_at: null }] }, now).hasPlus).toBe(false);
  });

  it("denies a revoked grant", () => {
    const grants = [{ expires_at: future, revoked_at: "2026-12-01T00:00:00.000Z" }];
    const r = plusAccess({ entitlement: null, grants }, now);
    expect(r.hasPlus).toBe(false);
    expect(r.giftedUntil).toBeNull();
  });

  it("keeps Play access without a grant", () => {
    const r = plusAccess({ entitlement: playPlus, grants: [] }, now);
    expect(r.hasPlus).toBe(true);
    expect(r.giftedUntil).toBeNull();
  });

  it("allows Play plus together with a grant, reporting the latest gift", () => {
    const grants = [{ expires_at: future, revoked_at: null }, { expires_at: "2027-02-01T00:00:00.000Z", revoked_at: null }];
    const r = plusAccess({ entitlement: playPlus, grants }, now);
    expect(r.hasPlus).toBe(true);
    expect(r.giftedUntil).toBe(future);
  });

  it("denies with neither source", () => {
    expect(plusAccess({ entitlement: null, grants: [] }, now).hasPlus).toBe(false);
    expect(plusAccess({ entitlement: undefined, grants: null }, now).hasPlus).toBe(false);
  });
});

describe("Plus access with a forever gift (expires_at null)", () => {
  const now = Date.parse("2026-12-08T00:00:00.000Z");

  it("grants access forever and reports it", () => {
    const r = plusAccess({ entitlement: null, grants: [{ expires_at: null, revoked_at: null }] }, now);
    expect(r.hasPlus).toBe(true);
    expect(r.giftedForever).toBe(true);
    expect(r.giftedUntil).toBeNull();
  });

  it("a revoked forever gift gives nothing", () => {
    const r = plusAccess({ entitlement: null, grants: [{ expires_at: null, revoked_at: "2026-12-01T00:00:00.000Z" }] }, now);
    expect(r.hasPlus).toBe(false);
    expect(r.giftedForever).toBe(false);
  });

  it("forever wins over a timed gift", () => {
    const grants = [{ expires_at: "2027-03-01T00:00:00.000Z", revoked_at: null }, { expires_at: null, revoked_at: null }];
    const r = plusAccess({ entitlement: null, grants }, now);
    expect(r.giftedForever).toBe(true);
    expect(r.giftedUntil).toBeNull();
  });

  it("timed gifts alone are not forever", () => {
    expect(plusAccess({ entitlement: null, grants: [{ expires_at: "2027-03-01T00:00:00.000Z", revoked_at: null }] }, now).giftedForever).toBe(false);
  });
});
