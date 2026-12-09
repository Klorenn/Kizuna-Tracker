export const ENTITLEMENT_STATUSES = [
  "active",
  "canceling",
  "grace_period",
  "on_hold",
  "paused",
  "expired",
  "revoked",
] as const;

export type EntitlementStatus = (typeof ENTITLEMENT_STATUSES)[number];

export const ENTITLEMENT_STATUS_LABEL: Record<EntitlementStatus, string> = {
  active: "Activa",
  canceling: "Cancelando",
  grace_period: "Periodo de gracia",
  on_hold: "En espera",
  paused: "Pausada",
  expired: "Vencida",
  revoked: "Revocada",
};

/** Max rows per list on the subscriptions page (keeps the profiles `.in()` lookup URL small). */
export const LIST_CAP = 200;

export function hitCap(rows: readonly unknown[]): boolean {
  return rows.length >= LIST_CAP;
}

/** First `status` value if it is a known status; anything else falls back to null (no filter). */
export function parseStatusFilter(sp: Record<string, string | string[] | undefined>): EntitlementStatus | null {
  const raw = Array.isArray(sp.status) ? sp.status[0] : sp.status;
  return (ENTITLEMENT_STATUSES as readonly string[]).includes(raw ?? "") ? (raw as EntitlementStatus) : null;
}

export function withUsernames<T extends { user_id: string }>(
  rows: T[],
  profiles: { id: string; username: string }[],
): (T & { username: string | null })[] {
  const names = new Map(profiles.map((p) => [p.id, p.username]));
  return rows.map((r) => ({ ...r, username: names.get(r.user_id) ?? null }));
}
