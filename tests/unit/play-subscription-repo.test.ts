import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { hashPlayToken, obfuscatedPlayAccountId, PermanentPlayError } from "@/lib/google-play";
import { PlayTokenAlreadyLinkedError, revokePlaySubscription, savePlaySubscription } from "@/lib/play-subscription-repo";

type Row = Record<string, unknown>;
function fakeDb(tokens: Row[]) {
  const writes: Array<{ table: string; op: string; row: Row }> = [];
  const db = {
    from(table: string) {
      const filters: Array<[string, unknown, boolean]> = [];
      let patch: Row | null = null;
      const match = (t: Row) => filters.every(([k, v, eq]) => (eq ? t[k] === v : t[k] !== v));
      const q = {
        select: () => q,
        eq: (k: string, v: unknown) => { filters.push([k, v, true]); return q; },
        neq: (k: string, v: unknown) => { filters.push([k, v, false]); return q; },
        maybeSingle: async () => ({ data: tokens.find(match) ?? null, error: null }),
        update: (row: Row) => { writes.push({ table, op: "update", row }); patch = row; return q; },
        upsert: async (row: Row) => {
          writes.push({ table, op: "upsert", row });
          if (table === "google_play_subscription_tokens") {
            const i = tokens.findIndex((t) => t.token_hash === row.token_hash);
            if (i >= 0) Object.assign(tokens[i], row);
            else tokens.push({ ...row });
          }
          return { error: null };
        },
        then: (res: (v: unknown) => void) => {
          const rows = tokens.filter(match);
          if (patch) rows.forEach((r) => Object.assign(r, patch));
          res({ data: rows, error: null });
        },
      };
      return q;
    },
  };
  return { db: db as never, writes };
}

const NOW = new Date("2026-12-08T00:00:00Z");
const activePurchase = (userId: string, state = "SUBSCRIPTION_STATE_ACTIVE") => ({
  subscriptionState: state,
  externalAccountIdentifiers: { obfuscatedExternalAccountId: obfuscatedPlayAccountId(userId) },
  lineItems: [{ productId: "kizuna_plus", expiryTime: "2099-01-01T00:00:00Z", offerDetails: { basePlanId: "annual" } }],
});
const tokenRow = (token: string, userId: string, state: string) => ({
  token_hash: hashPlayToken(token), user_id: userId, plan: "annual", state, expires_at: "2099-01-01T00:00:00Z",
});

describe("play subscription repo", () => {
  it("throws permanent errors for account mismatch", async () => {
    const { db } = fakeDb([]);
    await expect(savePlaySubscription(db, "u1", "t", {})).rejects.toBeInstanceOf(PermanentPlayError);
  });

  it("throws PlayTokenAlreadyLinkedError when another account owns the token", async () => {
    const { db } = fakeDb([tokenRow("t", "u2", "SUBSCRIPTION_STATE_ACTIVE")]);
    const err = await savePlaySubscription(db, "u1", "t", activePurchase("u1"), NOW).catch((e) => e);
    expect(err).toBeInstanceOf(PlayTokenAlreadyLinkedError);
    expect(err).toBeInstanceOf(PermanentPlayError);
  });

  it("keeps a revoked token revoked when it is saved again as ACTIVE", async () => {
    const rows = [tokenRow("t", "u1", "SUBSCRIPTION_STATE_REVOKED")];
    const { db, writes } = fakeDb(rows);
    const res = await savePlaySubscription(db, "u1", "t", activePurchase("u1"), NOW);
    expect(res.active).toBe(false);
    expect(rows[0].state).toBe("SUBSCRIPTION_STATE_REVOKED");
    expect(writes.find((w) => w.table === "subscription_entitlements")?.row.status).toBe("revoked");
  });

  it("revokes a known token and removes Plus access", async () => {
    const hash = hashPlayToken("tok");
    const { db, writes } = fakeDb([tokenRow("tok", "u1", "SUBSCRIPTION_STATE_ACTIVE")]);
    expect(await revokePlaySubscription(db, hash, NOW)).toBe(true);
    expect(writes.find((w) => w.table === "google_play_subscription_tokens")?.row.state).toBe("SUBSCRIPTION_STATE_REVOKED");
    expect(writes.find((w) => w.table === "subscription_entitlements")?.row).toMatchObject({ user_id: "u1", status: "revoked" });
  });

  it("keeps Plus when another token of the user is still active", async () => {
    const { db, writes } = fakeDb([
      tokenRow("old", "u1", "SUBSCRIPTION_STATE_ACTIVE"),
      tokenRow("new", "u1", "SUBSCRIPTION_STATE_ACTIVE"),
    ]);
    await revokePlaySubscription(db, hashPlayToken("old"), NOW);
    expect(writes.find((w) => w.table === "subscription_entitlements")?.row).toMatchObject({ user_id: "u1", status: "active" });
  });

  it("returns false for an unknown token", async () => {
    const { db, writes } = fakeDb([]);
    expect(await revokePlaySubscription(db, hashPlayToken("nope"))).toBe(false);
    expect(writes).toHaveLength(0);
  });
});
