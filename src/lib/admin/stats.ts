export type AdminStats = {
  usersTotal: number;
  usersNew7d: number;
  usersNew30d: number;
  usersDeleted: number;
  active7d: number;
  checkinsDaily: { date: string; count: number }[];
  subscriptions: { plan: string; status: string; count: number }[];
  plusGifted: number;
  feedbackNew: number;
  errors24h: number;
};

export type AdminAction = "grant_plus" | "revoke_plus" | "suspend" | "unsuspend" | "delete_habit" | "delete_checkin" | "update_settings" | "set_discoverable" | "set_hidden";

export const ACTION_LABEL: Record<AdminAction, string> = {
  grant_plus: "Regaló Plus",
  revoke_plus: "Revocó un regalo",
  suspend: "Suspendió",
  unsuspend: "Reactivó",
  delete_habit: "Eliminó un hábito",
  delete_checkin: "Eliminó una foto",
  update_settings: "Cambió los ajustes",
  set_discoverable: "Cambió su visibilidad",
  set_hidden: "Ocultó o mostró la cuenta",
};

const num = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) ? v : 0);
const str = (v: unknown): string => (typeof v === "string" ? v : "");
const list = (v: unknown): Record<string, unknown>[] =>
  Array.isArray(v) ? v.filter((x): x is Record<string, unknown> => !!x && typeof x === "object") : [];

/** Maps the snake_case jsonb from admin_stats(); anything missing or malformed becomes 0 / []. */
export function toAdminStats(raw: unknown): AdminStats {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  return {
    usersTotal: num(r.users_total),
    usersNew7d: num(r.users_new_7d),
    usersNew30d: num(r.users_new_30d),
    usersDeleted: num(r.users_deleted),
    active7d: num(r.active_7d),
    checkinsDaily: list(r.checkins_daily).map((d) => ({ date: str(d.date), count: num(d.count) })),
    subscriptions: list(r.subscriptions).map((s) => ({ plan: str(s.plan), status: str(s.status), count: num(s.count) })),
    plusGifted: num(r.plus_gifted),
    feedbackNew: num(r.feedback_new),
    errors24h: num(r.errors_24h),
  };
}

export function barPercent(count: number, max: number): number {
  return max <= 0 ? 0 : Math.round((count / max) * 100);
}

/** Like toAdminStats, but null when the RPC payload is unusable, so callers never show fake zeros. */
export function parseAdminStats(raw: unknown): AdminStats | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  return toAdminStats(raw);
}
