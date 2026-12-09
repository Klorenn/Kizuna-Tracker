import "server-only";
import type { createAdminClient } from "@/lib/supabase/admin";
import { entitlementFromPlay, hashPlayToken, PermanentPlayError, PLAY_PLUS_PRODUCT_ID, type PlaySubscription } from "@/lib/google-play";

const REVOKED = "SUBSCRIPTION_STATE_REVOKED";

type Admin = ReturnType<typeof createAdminClient>;

export class PlayTokenAlreadyLinkedError extends PermanentPlayError {}

/** Store only a one-way purchase-token hash, then derive the account entitlement from all known tokens. */
export async function savePlaySubscription(
  db: Admin,
  userId: string,
  token: string,
  verified: PlaySubscription,
  now = new Date(),
) {
  const entitlement = entitlementFromPlay(verified, userId, now.getTime());
  if (!entitlement) throw new PermanentPlayError("Play subscription did not match the signed-in account");
  const tokenHash = hashPlayToken(token);
  const { data: prior, error: priorError } = await db
    .from("google_play_subscription_tokens")
    .select("user_id,state")
    .eq("token_hash", tokenHash)
    .maybeSingle();
  if (priorError) throw priorError;
  if (prior && prior.user_id !== userId) throw new PlayTokenAlreadyLinkedError("This Play purchase belongs to another Kizuna account");

  // A refunded/voided token stays revoked: later renewals or in-flight verifies must not give Plus back.
  if (prior?.state === REVOKED) {
    await syncEntitlement(db, userId, { plan: entitlement.plan, expiresAt: now.toISOString(), status: "revoked" }, now);
    return { entitlement: { ...entitlement, status: "revoked", accessAllowed: false }, active: false };
  }

  const fields = {
    plan: entitlement.plan,
    state: verified.subscriptionState ?? "unknown",
    expires_at: entitlement.expiresAt,
    updated_at: now.toISOString(),
  };
  // Existing rows: conditional update (never touches a row revoked meanwhile). New rows: insert.
  const { error: tokenError } = prior
    ? await db.from("google_play_subscription_tokens").update(fields).eq("token_hash", tokenHash).neq("state", REVOKED)
    : await db.from("google_play_subscription_tokens").upsert(
        { token_hash: tokenHash, user_id: userId, product_id: PLAY_PLUS_PRODUCT_ID, ...fields },
        { onConflict: "token_hash" },
      );
  if (tokenError) throw tokenError;

  await syncEntitlement(db, userId, entitlement, now);
  return { entitlement, active: entitlement.accessAllowed };
}

type Fallback = { plan: string; expiresAt: string; status: string };

/** Derive the account entitlement from every known token; `fallback` applies when none grants access. */
async function syncEntitlement(db: Admin, userId: string, fallback: Fallback, now: Date) {
  const { data: tokens, error: tokensError } = await db
    .from("google_play_subscription_tokens")
    .select("plan,state,expires_at")
    .eq("user_id", userId);
  if (tokensError) throw tokensError;
  const active = (tokens ?? [])
    .filter((row) =>
      new Date(row.expires_at).getTime() > now.getTime() &&
      ["SUBSCRIPTION_STATE_ACTIVE", "SUBSCRIPTION_STATE_CANCELED", "SUBSCRIPTION_STATE_IN_GRACE_PERIOD"].includes(row.state),
    )
    .sort((a, b) => Date.parse(b.expires_at) - Date.parse(a.expires_at))[0];
  const chosen = active
    ? {
        plan: active.plan,
        expiresAt: active.expires_at,
        status:
          active.state === "SUBSCRIPTION_STATE_CANCELED"
            ? "canceling"
            : active.state === "SUBSCRIPTION_STATE_IN_GRACE_PERIOD"
              ? "grace_period"
              : "active",
      }
    : fallback;
  const { error: entitlementError } = await db.from("subscription_entitlements").upsert(
    {
      user_id: userId,
      plan: chosen.plan,
      status: chosen.status,
      expires_at: chosen.expiresAt,
      updated_at: now.toISOString(),
    },
    { onConflict: "user_id" },
  );
  if (entitlementError) throw entitlementError;
}

/** Refund/void: mark the token revoked and recompute access. Returns false when the token is unknown. */
export async function revokePlaySubscription(db: Admin, tokenHash: string, now = new Date()): Promise<boolean> {
  const { data: row, error } = await db
    .from("google_play_subscription_tokens")
    .select("user_id,plan")
    .eq("token_hash", tokenHash)
    .maybeSingle();
  if (error) throw error;
  if (!row) return false;
  const { error: updateError } = await db
    .from("google_play_subscription_tokens")
    .update({ state: REVOKED, updated_at: now.toISOString() })
    .eq("token_hash", tokenHash);
  if (updateError) throw updateError;
  await syncEntitlement(db, row.user_id, { plan: row.plan, expiresAt: now.toISOString(), status: "revoked" }, now);
  return true;
}
