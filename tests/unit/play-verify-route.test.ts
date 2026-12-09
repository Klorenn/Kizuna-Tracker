import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const getPlaySubscription = vi.fn();
const acknowledgePlaySubscription = vi.fn();
vi.mock("@/lib/google-play", async (orig) => ({
  ...(await orig<typeof import("@/lib/google-play")>()),
  getPlaySubscription: (...a: unknown[]) => getPlaySubscription(...a),
  acknowledgePlaySubscription: (...a: unknown[]) => acknowledgePlaySubscription(...a),
}));
const savePlaySubscription = vi.fn();
vi.mock("@/lib/play-subscription-repo", async (orig) => ({
  ...(await orig<typeof import("@/lib/play-subscription-repo")>()),
  savePlaySubscription: (...a: unknown[]) => savePlaySubscription(...a),
}));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({}) }));
vi.mock("@/lib/supabase/bearer", () => ({ verifyJwt: async () => ({ sub: "u1" }) }));

import { POST } from "@/app/api/play/subscription/verify/route";
import { PlayTokenAlreadyLinkedError } from "@/lib/play-subscription-repo";
import { PermanentPlayError } from "@/lib/google-play";

const jwt = "aaa.bbb.ccc";
const token = "x".repeat(32);
const req = () =>
  new Request("https://kizuna.app/api/play/subscription/verify", {
    method: "POST",
    headers: { authorization: `Bearer ${jwt}`, "content-type": "application/json" },
    body: JSON.stringify({ purchaseToken: token, productId: "kizuna_plus" }),
  });
const purchase = (ack: string, state = "SUBSCRIPTION_STATE_ACTIVE") => ({ subscriptionState: state, acknowledgementState: ack });
const saved = { active: true, entitlement: { expiresAt: "2027-01-01T00:00:00.000Z" } };

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  savePlaySubscription.mockResolvedValue(saved);
  acknowledgePlaySubscription.mockResolvedValue(undefined);
});

describe("POST /api/play/subscription/verify", () => {
  it("acknowledges a pending active purchase after saving", async () => {
    getPlaySubscription.mockResolvedValue(purchase("ACKNOWLEDGEMENT_STATE_PENDING"));
    const res = await POST(req());
    expect(res.status).toBe(200);
    expect(acknowledgePlaySubscription).toHaveBeenCalledWith(token);
    expect(savePlaySubscription.mock.invocationCallOrder[0]).toBeLessThan(acknowledgePlaySubscription.mock.invocationCallOrder[0]);
  });

  it("skips acknowledgement when already acknowledged or not active", async () => {
    getPlaySubscription.mockResolvedValue(purchase("ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED"));
    await POST(req());
    getPlaySubscription.mockResolvedValue(purchase("ACKNOWLEDGEMENT_STATE_PENDING", "SUBSCRIPTION_STATE_EXPIRED"));
    await POST(req());
    expect(acknowledgePlaySubscription).not.toHaveBeenCalled();
  });

  it("still answers 200 when acknowledgement fails", async () => {
    getPlaySubscription.mockResolvedValue(purchase("ACKNOWLEDGEMENT_STATE_PENDING"));
    acknowledgePlaySubscription.mockRejectedValue(new Error("boom"));
    const res = await POST(req());
    expect(res.status).toBe(200);
    expect(console.error).toHaveBeenCalled();
  });

  it("maps permanent errors to 409 and transient ones to 503", async () => {
    getPlaySubscription.mockResolvedValue(purchase("ACKNOWLEDGEMENT_STATE_PENDING"));
    savePlaySubscription.mockRejectedValueOnce(new PlayTokenAlreadyLinkedError("x"));
    expect((await POST(req())).status).toBe(409);
    savePlaySubscription.mockRejectedValueOnce(new PermanentPlayError("did not match"));
    expect((await POST(req())).status).toBe(409);
    savePlaySubscription.mockRejectedValueOnce(new Error("db down"));
    expect((await POST(req())).status).toBe(503);
  });
});
