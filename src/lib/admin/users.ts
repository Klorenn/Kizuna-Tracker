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

export type DetailOutcome = "not_found" | "failed" | "ok";

/** Decides what the user detail page renders from the auth + profile reads. A missing auth user is a 404 from Supabase, not a failure. */
export function detailOutcome(r: {
  authError: { status?: number; code?: string } | null | undefined;
  authUser: unknown;
  profileError: unknown;
  profile: unknown;
}): DetailOutcome {
  if (r.profileError) return "failed";
  if (r.authError) {
    const missing = r.authError.status === 404 || r.authError.code === "user_not_found";
    if (!missing) return "failed";
    return r.profile ? "failed" : "not_found";
  }
  return !r.authUser && !r.profile ? "not_found" : "ok";
}

export const USERS_PAGE_SIZE = 25;
const MAX_PAGE = 10_000;

/** `?page=N` → integer 1..10000. Anything that is not plain digits falls back to 1. */
export function parsePage(v: unknown): number {
  const raw = Array.isArray(v) ? v[0] : v;
  if (typeof raw !== "string" || !/^\d+$/.test(raw.trim())) return 1;
  const n = Number(raw.trim());
  if (!Number.isSafeInteger(n)) return MAX_PAGE;
  return Math.min(Math.max(n, 1), MAX_PAGE);
}

export function pageCount(total: number, size: number): number {
  return Math.max(1, Math.ceil(total / size));
}
