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
