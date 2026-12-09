import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const getAccessToken = vi.fn(async () => ({ token: "access-token" }));
vi.mock("google-auth-library", () => ({
  GoogleAuth: class {
    async getClient() {
      return { getAccessToken };
    }
  },
}));

import {
  acknowledgePlaySubscription,
  entitlementFromPlay,
  getPlaySubscription,
  hashPlayToken,
  obfuscatedPlayAccountId,
  PermanentPlayError,
  shouldAcknowledge,
} from "@/lib/google-play";

const accountId = (userId: string) => obfuscatedPlayAccountId(userId);
const activePurchase = (userId: string, state = "SUBSCRIPTION_STATE_ACTIVE", expiryTime = "2027-01-01T00:00:00Z") => ({
  subscriptionState: state,
  externalAccountIdentifiers: { obfuscatedExternalAccountId: accountId(userId) },
  lineItems: [{ productId: "kizuna_plus", expiryTime, offerDetails: { basePlanId: "annual" } }],
});

describe("Google Play subscription verification", () => {
  it("hashes purchase tokens before storing them", () => {
    const hash = hashPlayToken("example-purchase-token");
    expect(hash).toMatch(/^[a-f0-9]{64}$/);
    expect(hash).not.toContain("example-purchase-token");
  });

  it("grants active Plus access only to the bound account", () => {
    expect(entitlementFromPlay(activePurchase("user-1"), "user-1", Date.parse("2026-12-08T00:00:00Z"))).toEqual({
      plan: "annual",
      expiresAt: "2027-01-01T00:00:00.000Z",
      status: "active",
      accessAllowed: true,
    });
    expect(entitlementFromPlay(activePurchase("user-1"), "user-2")).toBeNull();
  });

  it("keeps canceled subscriptions active until their paid-through date", () => {
    const result = entitlementFromPlay(activePurchase("user-1", "SUBSCRIPTION_STATE_CANCELED"), "user-1", Date.parse("2026-12-08T00:00:00Z"));
    expect(result?.status).toBe("canceling");
    expect(result?.accessAllowed).toBe(true);
  });

  it.each(["SUBSCRIPTION_STATE_ON_HOLD", "SUBSCRIPTION_STATE_PAUSED", "SUBSCRIPTION_STATE_PENDING", "SUBSCRIPTION_STATE_EXPIRED"])(
    "does not grant access for %s",
    (state) => {
      expect(entitlementFromPlay(activePurchase("user-1", state), "user-1", Date.parse("2026-12-08T00:00:00Z"))?.accessAllowed).toBe(false);
    },
  );

  it("rejects unknown plan identifiers", () => {
    const purchase = activePurchase("user-1");
    purchase.lineItems[0].offerDetails.basePlanId = "quarterly";
    expect(entitlementFromPlay(purchase, "user-1")).toBeNull();
  });
});

describe("Play acknowledgement", () => {
  const withEnv = () => {
    process.env.GOOGLE_PLAY_SERVICE_ACCOUNT_JSON = JSON.stringify({ client_email: "a@b.c", private_key: "k" });
    process.env.GOOGLE_PLAY_PACKAGE_NAME = "com.example.app";
  };

  it("posts to the v1 :acknowledge endpoint", async () => {
    withEnv();
    const fetcher = vi.fn(async () => new Response("{}", { status: 200 }));
    await acknowledgePlaySubscription("tok/en", fetcher as unknown as typeof fetch);
    const [url, init] = fetcher.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(
      "https://androidpublisher.googleapis.com/androidpublisher/v3/applications/com.example.app/purchases/subscriptions/kizuna_plus/tokens/tok%2Fen:acknowledge",
    );
    expect(init.method).toBe("POST");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer access-token");
  });

  it("throws when Play rejects the acknowledgement", async () => {
    withEnv();
    const fetcher = vi.fn(async () => new Response("no", { status: 500 }));
    await expect(acknowledgePlaySubscription("t", fetcher as unknown as typeof fetch)).rejects.toThrow(/500/);
  });

  it("only acknowledges pending purchases that grant access", () => {
    const pending = (state: string) => ({ ...activePurchase("u", state), acknowledgementState: "ACKNOWLEDGEMENT_STATE_PENDING" });
    expect(shouldAcknowledge(pending("SUBSCRIPTION_STATE_ACTIVE"))).toBe(true);
    expect(shouldAcknowledge(pending("SUBSCRIPTION_STATE_IN_GRACE_PERIOD"))).toBe(true);
    expect(shouldAcknowledge(pending("SUBSCRIPTION_STATE_EXPIRED"))).toBe(false);
    expect(shouldAcknowledge(pending("SUBSCRIPTION_STATE_PENDING"))).toBe(false);
    expect(shouldAcknowledge({ ...activePurchase("u"), acknowledgementState: "ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED" })).toBe(false);
  });

  it("classifies Play 4xx lookups as permanent and 5xx as transient", async () => {
    withEnv();
    const fail = (status: number) => getPlaySubscription("t", (async () => new Response("", { status })) as unknown as typeof fetch);
    await expect(fail(410)).rejects.toBeInstanceOf(PermanentPlayError);
    await expect(fail(404)).rejects.toBeInstanceOf(PermanentPlayError);
    await expect(fail(503)).rejects.not.toBeInstanceOf(PermanentPlayError);
  });
});
