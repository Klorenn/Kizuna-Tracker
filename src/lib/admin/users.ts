export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(v: unknown): v is string {
  return typeof v === "string" && UUID_RE.test(v);
}

/** First value if an array, trimmed; null unless 2-100 chars. */
export function normalizeSearchQuery(v: unknown): string | null {
  const raw = Array.isArray(v) ? v[0] : v;
  if (typeof raw !== "string") return null;
  const q = raw.trim();
  return q.length >= 2 && q.length <= 100 ? q : null;
}

export type AccountState = "activa" | "suspendida" | "eliminada";

export function accountState(
  u: { bannedUntil: string | null; deletedAt: string | null },
  now = Date.now(),
): AccountState {
  if (u.deletedAt) return "eliminada";
  if (u.bannedUntil) {
    const t = Date.parse(u.bannedUntil);
    if (Number.isFinite(t) && t > now) return "suspendida";
  }
  return "activa";
}

export const ACCOUNT_STATE_LABEL: Record<AccountState, string> = {
  activa: "Activa",
  suspendida: "Suspendida",
  eliminada: "Eliminada",
};
