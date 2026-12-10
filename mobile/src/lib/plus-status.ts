import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "../../../src/lib/supabase/database.types";
import { hasPlusAccess, plusAccess, type PlusGrant } from "../../../src/lib/subscription-access";

export type PlayEntitlement = { plan: string; status: string; expires_at: string } | null;
export type PlusGift = { forever: boolean; expiresAt: string | null };
export type PremiumState = {
  plus: boolean;
  /** What the screen shows: an active gift wins over Play, so a gifted user never sees a purchase prompt. */
  source: "play" | "gift" | null;
  /** A Play subscription still grants access (kept so it can be managed/cancelled while a gift is active). */
  playActive: boolean;
  playExpiresAt: string | null;
  gift: PlusGift | null;
  canPurchase: boolean;
};

/** Same rule as the web (plusAccess): Play entitlement OR an unrevoked, unexpired (or forever) owner gift. */
export function premiumState(entitlement: PlayEntitlement, grants: readonly PlusGrant[] | null | undefined, now = Date.now()): PremiumState {
  const access = plusAccess({ entitlement, grants }, now);
  const playActive = hasPlusAccess(entitlement, now);
  const gift = access.giftedForever || access.giftedUntil ? { forever: access.giftedForever, expiresAt: access.giftedUntil } : null;
  return {
    plus: access.hasPlus,
    source: gift ? "gift" : playActive ? "play" : null,
    playActive,
    playExpiresAt: playActive && entitlement ? entitlement.expires_at : null,
    gift,
    canPurchase: !access.hasPlus,
  };
}

const MONTHS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

/** "Tienes Plus de regalo" + "Sin vencimiento" or "hasta el 9 mar 2027" (UTC day, like the admin panel). */
export function giftCopy(gift: PlusGift): { title: string; detail: string } {
  const d = gift.expiresAt ? new Date(gift.expiresAt) : null;
  const detail =
    gift.forever || !d || Number.isNaN(d.getTime())
      ? "Sin vencimiento"
      : `hasta el ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
  return { title: "Tienes Plus de regalo", detail };
}

/** Reads the signed-in user's own entitlement and gifts with their JWT (RLS: own rows only). */
export async function loadPremiumState(
  client: Pick<SupabaseClient<Database>, "from">,
  now = Date.now(),
): Promise<{ state: PremiumState; entitlement: PlayEntitlement; error: boolean }> {
  const [ent, grants] = await Promise.all([
    client.from("subscription_entitlements").select("plan,status,expires_at").maybeSingle(),
    client.from("plus_grants").select("expires_at,revoked_at").is("revoked_at", null),
  ]);
  const entitlement = (ent.data ?? null) as PlayEntitlement;
  return { state: premiumState(entitlement, grants.data, now), entitlement, error: Boolean(ent.error || grants.error) };
}
