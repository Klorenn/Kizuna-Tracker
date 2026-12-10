import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";

export type PlusEntitlement = { status: string; expires_at: string } | null | undefined;
/** expires_at null = an owner gift with no end date. */
export type PlusGrant = { expires_at: string | null; revoked_at: string | null };
export type PlusAccess = {
  hasPlus: boolean;
  /** ISO expiry of the latest active timed owner gift, or null (also null when a forever gift is active). */
  giftedUntil: string | null;
  /** An unrevoked owner gift with no end date exists. */
  giftedForever: boolean;
};

/** Access stays available through paid cancellation and Google Play's grace period, until expiry. */
export function hasPlusAccess(entitlement: PlusEntitlement, now = Date.now()): boolean {
  if (!entitlement || !["active", "canceling", "grace_period"].includes(entitlement.status)) return false;
  const expiry = Date.parse(entitlement.expires_at);
  return Number.isFinite(expiry) && expiry > now;
}

/** Plus is on when Google Play says so OR an unrevoked, unexpired (or never-expiring) owner gift exists. Pure: sources are passed in. */
export function plusAccess(
  sources: { entitlement: PlusEntitlement; grants: readonly PlusGrant[] | null | undefined },
  now = Date.now(),
): PlusAccess {
  let giftedUntil: string | null = null;
  let giftedForever = false;
  let latest = -Infinity;
  for (const g of sources.grants ?? []) {
    if (g.revoked_at) continue;
    if (g.expires_at === null) {
      giftedForever = true;
      continue;
    }
    const expiry = Date.parse(g.expires_at);
    if (g.revoked_at || !Number.isFinite(expiry) || expiry <= now) continue;
    if (expiry > latest) {
      latest = expiry;
      giftedUntil = g.expires_at;
    }
  }
  if (giftedForever) giftedUntil = null;
  return { hasPlus: hasPlusAccess(sources.entitlement, now) || giftedForever || giftedUntil !== null, giftedUntil, giftedForever };
}

/** Loads both sources for the signed-in user (RLS limits each to their own rows). `error` is true if either read failed. */
export async function loadPlusAccess(
  supabase: Pick<SupabaseClient<Database>, "from">,
  now = Date.now(),
): Promise<PlusAccess & { error: boolean }> {
  const [ent, grants] = await Promise.all([
    supabase.from("subscription_entitlements").select("status,expires_at").maybeSingle(),
    supabase.from("plus_grants").select("expires_at,revoked_at").is("revoked_at", null),
  ]);
  return { ...plusAccess({ entitlement: ent.data, grants: grants.data }, now), error: Boolean(ent.error || grants.error) };
}
