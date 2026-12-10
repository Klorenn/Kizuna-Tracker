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

/**
 * Epoch ms of a Postgres timestamptz ("2027-03-09 20:00:00.123456+00") or ISO string. Hermes' Date.parse is strict,
 * so: "T" separator, fraction trimmed to ms, offset as ±HH:MM. NaN when unparseable.
 */
export function parseTimestamp(value: string): number {
  const m = /^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2}(?::\d{2})?)(?:\.(\d+))?\s*(Z|[+-]\d{2}(?::?\d{2})?)?$/i.exec(value.trim());
  if (!m) return NaN;
  const [, day, time, fraction, zone] = m;
  const ms = fraction ? `.${fraction.slice(0, 3).padEnd(3, "0")}` : "";
  let tz = "Z";
  if (zone && zone.toUpperCase() !== "Z") {
    const digits = zone.slice(1).replace(":", "");
    tz = `${zone[0]}${digits.slice(0, 2)}:${digits.slice(2, 4) || "00"}`;
  }
  return Date.parse(`${day}T${time.length === 5 ? `${time}:00` : time}${ms}${tz}`);
}

function toIso(value: string): string {
  const ms = parseTimestamp(value);
  return Number.isFinite(ms) ? new Date(ms).toISOString() : value;
}

/** "9 mar 2027" on the device's local calendar; null when unparseable. Used for both gift and Play dates. */
export function formatLocalDay(value: string): string | null {
  const ms = parseTimestamp(value);
  if (!Number.isFinite(ms)) return null;
  const d = new Date(ms);
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}

/** "Tienes Plus de regalo" + "Sin vencimiento" or "hasta el 9 mar 2027" (local day). */
export function giftCopy(gift: PlusGift): { title: string; detail: string } {
  const day = !gift.forever && gift.expiresAt ? formatLocalDay(gift.expiresAt) : null;
  return { title: "Tienes Plus de regalo", detail: day ? `hasta el ${day}` : "Sin vencimiento" };
}

const UNKNOWN: PremiumState = { plus: false, source: null, playActive: false, playExpiresAt: null, gift: null, canPurchase: false };

/**
 * Fail safe: a failed (or thrown, result null) status read keeps the last known state, and with none never offers a
 * purchase, so a gifted user is not shown an enabled paywall because a read failed.
 */
export function applyPremiumResult(
  previous: PremiumState | null,
  result: { state: PremiumState; error: boolean } | null,
): { state: PremiumState; failed: boolean } {
  if (result && !result.error) return { state: result.state, failed: false };
  return { state: previous ?? UNKNOWN, failed: true };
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
  const raw = (ent.data ?? null) as PlayEntitlement;
  const entitlement = raw ? { ...raw, expires_at: toIso(raw.expires_at) } : null;
  const gifts = grants.data?.map((g) => ({ ...g, expires_at: g.expires_at === null ? null : toIso(g.expires_at) }));
  return { state: premiumState(entitlement, gifts, now), entitlement, error: Boolean(ent.error || grants.error) };
}
