import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const verifyIdToken = vi.fn();
vi.mock("google-auth-library", () => ({ OAuth2Client: class { verifyIdToken = verifyIdToken; } }));

const getPlaySubscription = vi.fn();
const acknowledgePlaySubscription = vi.fn();
vi.mock("@/lib/google-play", async (orig) => ({
  ...(await orig<typeof import("@/lib/google-play")>()),
  getPlaySubscription: (...a: unknown[]) => getPlaySubscription(...a),
  acknowledgePlaySubscription: (...a: unknown[]) => acknowledgePlaySubscription(...a),
}));
const savePlaySubscription = vi.fn();
const revokePlaySubscription = vi.fn();
vi.mock("@/lib/play-subscription-repo", async (orig) => ({
  ...(await orig<typeof import("@/lib/play-subscription-repo")>()),
  savePlaySubscription: (...a: unknown[]) => savePlaySubscription(...a),
  revokePlaySubscription: (...a: unknown[]) => revokePlaySubscription(...a),
}));
const owner = vi.fn();
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from: () => ({ select: () => ({ eq: (_c: string, hash: string) => ({ maybeSingle: async () => owner(hash) }) }) }),
  }),
}));

import { POST } from "@/app/api/play/rtdn/route";
import { hashPlayToken, obfuscatedPlayAccountId, PermanentPlayError, playPackageName } from "@/lib/google-play";
import { PlayTokenAlreadyLinkedError } from "@/lib/play-subscription-repo";

const token = "t".repeat(32);
function push(notice: unknown, opts: { auth?: string | null; raw?: string } = {}) {
  const data = opts.raw ?? Buffer.from(JSON.stringify(notice)).toString("base64");
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (opts.auth !== null) headers.authorization = opts.auth ?? "Bearer id-token";
  return new Request("https://kizuna.app/api/play/rtdn", { method: "POST", headers, body: JSON.stringify({ message: { data } }) });
}
const sub = (over: Record<string, unknown> = {}) => ({
  packageName: playPackageName(),
  subscriptionNotification: { purchaseToken: token, subscriptionId: "kizuna_plus", notificationType: 2, ...over },
});
const voided = { packageName: playPackageName(), voidedPurchaseNotification: { purchaseToken: token, orderId: "o", productType: 1 } };
const pending = { subscriptionState: "SUBSCRIPTION_STATE_ACTIVE", acknowledgementState: "ACKNOWLEDGEMENT_STATE_PENDING" };

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
  process.env.PLAY_PUBSUB_AUDIENCE = "aud";
  process.env.PLAY_PUBSUB_SERVICE_ACCOUNT_EMAIL = "pubsub@x.iam";
  verifyIdToken.mockResolvedValue({ getPayload: () => ({ email: "pubsub@x.iam", email_verified: true }) });
  owner.mockResolvedValue({ data: { user_id: "u1" }, error: null });
  getPlaySubscription.mockResolvedValue(pending);
  savePlaySubscription.mockResolvedValue({});
  revokePlaySubscription.mockResolvedValue(undefined);
  acknowledgePlaySubscription.mockResolvedValue(undefined);
});

describe("POST /api/play/rtdn", () => {
  it("401 on missing, invalid or wrong-identity OIDC", async () => {
    expect((await POST(push(sub(), { auth: null }))).status).toBe(401);
    verifyIdToken.mockRejectedValueOnce(new Error("bad jwt"));
    expect((await POST(push(sub()))).status).toBe(401);
    verifyIdToken.mockResolvedValueOnce({ getPayload: () => ({ email: "evil@x", email_verified: true }) });
    expect((await POST(push(sub()))).status).toBe(401);
  });

  it("saves and acknowledges a pending active purchase", async () => {
    expect((await POST(push(sub()))).status).toBe(204);
    expect(savePlaySubscription).toHaveBeenCalled();
    expect(acknowledgePlaySubscription).toHaveBeenCalledWith(token);
  });

  it("does not fail when acknowledgement fails", async () => {
    acknowledgePlaySubscription.mockRejectedValue(new Error("boom"));
    expect((await POST(push(sub()))).status).toBe(204);
  });

  it("204 and logs on permanent errors", async () => {
    savePlaySubscription.mockRejectedValueOnce(new PermanentPlayError("did not match"));
    expect((await POST(push(sub()))).status).toBe(204);
    savePlaySubscription.mockRejectedValueOnce(new PlayTokenAlreadyLinkedError("linked"));
    expect((await POST(push(sub()))).status).toBe(204);
    getPlaySubscription.mockRejectedValueOnce(new PermanentPlayError("gone (410)"));
    expect((await POST(push(sub()))).status).toBe(204);
    expect(console.error).toHaveBeenCalled();
  });

  it("204 for malformed messages, wrong package and unknown product", async () => {
    expect((await POST(push(null, { raw: "!!notbase64json" }))).status).toBe(204);
    expect((await POST(push({ ...sub(), packageName: "other.app" }))).status).toBe(204);
    expect((await POST(push(sub({ subscriptionId: "other" })))).status).toBe(204);
  });

  it("503 on transient Play or DB failures", async () => {
    getPlaySubscription.mockRejectedValueOnce(new Error("Google Play verification failed (503)"));
    expect((await POST(push(sub()))).status).toBe(503);
    savePlaySubscription.mockRejectedValueOnce(new Error("db down"));
    expect((await POST(push(sub()))).status).toBe(503);
    owner.mockResolvedValueOnce({ data: null, error: new Error("db") });
    expect((await POST(push(sub()))).status).toBe(503);
  });

  it("revokes on a voided purchase notification", async () => {
    expect((await POST(push(voided))).status).toBe(204);
    expect(revokePlaySubscription).toHaveBeenCalledTimes(1);
    expect(revokePlaySubscription.mock.calls[0][1]).toMatch(/^[a-f0-9]{64}$/);
  });

  it("204 when the voided token is unknown, 503 when revoke hits a transient error", async () => {
    revokePlaySubscription.mockResolvedValueOnce(false);
    expect((await POST(push(voided))).status).toBe(204);
    revokePlaySubscription.mockRejectedValueOnce(new Error("db down"));
    expect((await POST(push(voided))).status).toBe(503);
  });

  describe("unknown token with linkedPurchaseToken", () => {
    const linked = "L".repeat(32);
    const withLink = (over: Record<string, unknown> = {}) => ({
      ...pending,
      linkedPurchaseToken: linked,
      externalAccountIdentifiers: { obfuscatedExternalAccountId: obfuscatedPlayAccountId("u1") },
      ...over,
    });
    const ownerByHash = (map: Record<string, string>) =>
      owner.mockImplementation(async (hash: string) => ({ data: map[hash] ? { user_id: map[hash] } : null, error: null }));

    it("resolves the owner through the linked token, saves and acknowledges", async () => {
      ownerByHash({ [hashPlayToken(linked)]: "u1" });
      getPlaySubscription.mockResolvedValue(withLink());
      expect((await POST(push(sub()))).status).toBe(204);
      expect(savePlaySubscription.mock.calls[0][1]).toBe("u1");
      expect(savePlaySubscription.mock.calls[0][2]).toBe(token);
      expect(acknowledgePlaySubscription).toHaveBeenCalledWith(token);
    });

    it("204 and saves nothing when the owner does not match the obfuscated account id", async () => {
      ownerByHash({ [hashPlayToken(linked)]: "u2" });
      getPlaySubscription.mockResolvedValue(withLink());
      expect((await POST(push(sub()))).status).toBe(204);
      expect(savePlaySubscription).not.toHaveBeenCalled();
      expect(console.error).toHaveBeenCalled();
    });

    it("204 and saves nothing when there is no linked token or it is unknown", async () => {
      ownerByHash({});
      getPlaySubscription.mockResolvedValue(withLink({ linkedPurchaseToken: undefined }));
      expect((await POST(push(sub()))).status).toBe(204);
      getPlaySubscription.mockResolvedValue(withLink());
      expect((await POST(push(sub()))).status).toBe(204);
      expect(savePlaySubscription).not.toHaveBeenCalled();
    });
  });
});
