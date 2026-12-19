import { isAdminUser } from "@/lib/client-errors/admin";
import { isUuid } from "@/lib/admin/users";

export type AdminCode =
  | "granted"
  | "revoked"
  | "suspended"
  | "unsuspended"
  | "habit_deleted"
  | "checkin_deleted"
  | "habit_in_use"
  | "forever_active"
  | "invalid"
  | "self"
  | "target_admin"
  | "deleted"
  | "not_found"
  | "failed"
  | "audit_failed"
  | "sessions_failed"
  | "hidden"
  | "shown";

export const ADMIN_MESSAGES: Record<AdminCode, string> = {
  granted: "Plus regalado.",
  revoked: "Regalo revocado.",
  suspended: "Cuenta suspendida.",
  unsuspended: "Cuenta reactivada.",
  habit_deleted: "Hábito eliminado.",
  checkin_deleted: "Foto eliminada. El hábito queda pendiente.",
  habit_in_use: "Ese hábito está en un reto o grupo activo: no se puede eliminar.",
  forever_active: "Ya tiene Plus para siempre. Revoca ese regalo antes de regalar otro.",
  invalid: "Revisa los datos del formulario.",
  self: "No puedes suspender tu propia cuenta.",
  target_admin: "No puedes suspender a otro admin.",
  deleted: "Esa cuenta está eliminada.",
  not_found: "No encontramos ese usuario, regalo, hábito o check-in.",
  failed: "No se pudo completar la acción. Inténtalo de nuevo.",
  audit_failed: "La acción se hizo, pero no se pudo registrar.",
  sessions_failed: "Cuenta suspendida, pero no se pudieron cerrar sus sesiones. Se cerrarán solas en menos de una hora.",
  hidden: "Cuenta oculta de búsquedas y del Resumen.",
  shown: "Cuenta visible de nuevo.",
};

/** Copy for a known code, else null (never echo arbitrary query-string text). */
export function adminMessage(v: unknown): string | null {
  const raw = Array.isArray(v) ? v[0] : v;
  return typeof raw === "string" && Object.hasOwn(ADMIN_MESSAGES, raw) ? ADMIN_MESSAGES[raw as AdminCode] : null;
}

/** Canonical (lowercase) uuid from a form field, or null. Every comparison, query and audit row uses this form. */
export function parseId(fd: FormData, key: string): string | null {
  const v = fd.get(key);
  return isUuid(v) ? v.toLowerCase() : null;
}

function text(fd: FormData, key: string, max: number): string | null {
  const v = fd.get(key);
  if (typeof v !== "string") return null;
  const t = v.trim();
  return t.length >= 1 && t.length <= max ? t : null;
}

/** months null = a gift with no end date (the form sends months=forever). */
export function parseGrant(fd: FormData): { ok: true; userId: string; months: number | null; reason: string } | { ok: false } {
  const userId = parseId(fd, "userId");
  const rawMonths = fd.get("months");
  const reason = text(fd, "reason", 120);
  if (!userId || !reason) return { ok: false };
  if (rawMonths === "forever") return { ok: true, userId, months: null, reason };
  if (typeof rawMonths !== "string" || !/^\d+$/.test(rawMonths)) return { ok: false };
  const months = Number(rawMonths);
  if (months < 1 || months > 36) return { ok: false };
  return { ok: true, userId, months, reason };
}

/** Audit-log line for a gift: "3 meses: motivo", "1 mes: motivo" or "Para siempre: motivo". */
export function grantDetail(months: number | null, reason: string): string {
  const span = months === null ? "Para siempre" : `${months} ${months === 1 ? "mes" : "meses"}`;
  return `${span}: ${reason}`;
}

/** grant_plus refuses any gift while a forever gift is active; everything else is a plain failure. */
export function grantErrorCode(message: string | null | undefined): AdminCode {
  return (message ?? "").includes("plus_forever_active") ? "forever_active" : "failed";
}

export function parseSuspend(fd: FormData): { ok: true; userId: string; reason: string } | { ok: false } {
  const userId = parseId(fd, "userId");
  const reason = text(fd, "reason", 200);
  if (!userId || !reason) return { ok: false };
  return { ok: true, userId, reason };
}

/** Strict: the form must send the literal "true" or "false" (anything else is invalid). */
export function parseHidden(fd: FormData): { ok: true; userId: string; hidden: boolean } | { ok: false } {
  const userId = parseId(fd, "userId");
  const v = fd.get("hidden");
  if (!userId || (v !== "true" && v !== "false")) return { ok: false };
  return { ok: true, userId, hidden: v === "true" };
}

export function canSuspend(actorId: string, targetId: string, allowlist: string | undefined): "self" | "target_admin" | null {
  const actor = actorId.toLowerCase();
  const target = targetId.toLowerCase();
  if (actor === target) return "self";
  const admins = (allowlist ?? "").toLowerCase();
  if (isAdminUser(target, admins)) return "target_admin";
  return null;
}
