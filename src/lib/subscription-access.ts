export type PlusEntitlement = { status: string; expires_at: string } | null | undefined;

/** Access stays available through paid cancellation and Google Play's grace period, until expiry. */
export function hasPlusAccess(entitlement: PlusEntitlement, now = Date.now()): boolean {
  if (!entitlement || !["active", "canceling", "grace_period"].includes(entitlement.status)) return false;
  const expiry = Date.parse(entitlement.expires_at);
  return Number.isFinite(expiry) && expiry > now;
}
