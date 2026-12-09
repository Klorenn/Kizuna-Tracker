import { isAdminUser } from "@/lib/client-errors/admin";
import { isUuid } from "@/lib/admin/users";

export type AdminCode =
  | "granted"
  | "revoked"
  | "suspended"
  | "unsuspended"
  | "invalid"
  | "self"
  | "target_admin"
  | "deleted"
  | "not_found"
  | "failed"
  | "audit_failed";

export const ADMIN_MESSAGES: Record<AdminCode, string> = {
  granted: "Plus regalado.",
  revoked: "Regalo revocado.",
  suspended: "Cuenta suspendida.",
  unsuspended: "Cuenta reactivada.",
  invalid: "Revisa los datos del formulario.",
  self: "No puedes suspender tu propia cuenta.",
  target_admin: "No puedes suspender a otro admin.",
  deleted: "Esa cuenta está eliminada.",
  not_found: "No encontramos ese usuario o regalo.",
  failed: "No se pudo completar la acción. Inténtalo de nuevo.",
  audit_failed: "La acción se hizo, pero no se pudo registrar.",
};

/** Copy for a known code, else null (never echo arbitrary query-string text). */
export function adminMessage(v: unknown): string | null {
  const raw = Array.isArray(v) ? v[0] : v;
  return typeof raw === "string" && Object.hasOwn(ADMIN_MESSAGES, raw) ? ADMIN_MESSAGES[raw as AdminCode] : null;
}

function text(fd: FormData, key: string, max: number): string | null {
  const v = fd.get(key);
  if (typeof v !== "string") return null;
  const t = v.trim();
  return t.length >= 1 && t.length <= max ? t : null;
}

export function parseGrant(fd: FormData): { ok: true; userId: string; months: number; reason: string } | { ok: false } {
  const userId = fd.get("userId");
  const rawMonths = fd.get("months");
  const reason = text(fd, "reason", 120);
  if (!isUuid(userId) || typeof rawMonths !== "string" || !/^\d+$/.test(rawMonths) || !reason) return { ok: false };
  const months = Number(rawMonths);
  if (months < 1 || months > 36) return { ok: false };
  return { ok: true, userId, months, reason };
}

export function parseSuspend(fd: FormData): { ok: true; userId: string; reason: string } | { ok: false } {
  const userId = fd.get("userId");
  const reason = text(fd, "reason", 200);
  if (!isUuid(userId) || !reason) return { ok: false };
  return { ok: true, userId, reason };
}

export function canSuspend(actorId: string, targetId: string, allowlist: string | undefined): "self" | "target_admin" | null {
  if (actorId === targetId) return "self";
  if (isAdminUser(targetId, allowlist)) return "target_admin";
  return null;
}
