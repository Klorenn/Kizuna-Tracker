import type { AccountState } from "@/lib/admin/users";
import { avatarUrl } from "@/lib/avatar";
import { isAvatarPreset } from "@/lib/avatar-presets";

/** Badge palette for admin status pills. Every badge also carries its label, so color is never the only cue. */
export type Tone = "accent" | "danger" | "outline" | "neutral";

const MONTHS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const WEEKDAY_INITIAL = ["D", "L", "M", "X", "J", "V", "S"];
const WEEKDAY = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];

function parse(v: string | null | undefined): Date | null {
  if (!v) return null;
  const d = new Date(/^\d{4}-\d{2}-\d{2}$/.test(v) ? `${v}T12:00:00Z` : v);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** "9 dic 2026" (UTC); em dash when there is no usable value. */
export function formatDay(v: string | null | undefined): string {
  const d = parse(v);
  if (!d) return "—";
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

/** End of an owner gift: "hasta el 9 mar 2027" (UTC day), or "Sin vencimiento" when it never expires (null). */
export function giftEnd(expiresAt: string | null): string {
  return expiresAt === null ? "Sin vencimiento" : `hasta el ${formatDay(expiresAt)}`;
}

/** Unrevoked and either never-expiring (null) or still in the future. */
export function isActiveGift(g: { expires_at: string | null; revoked_at: string | null }, now = Date.now()): boolean {
  if (g.revoked_at) return false;
  return g.expires_at === null || Date.parse(g.expires_at) > now;
}

/** "ahora", "hace 5 min", "hace 3 h", "ayer", "hace 4 días", then the plain date. */
export function relativeTime(v: string | null | undefined, now = Date.now()): string {
  const d = parse(v);
  if (!d) return "—";
  const sec = Math.max(0, Math.floor((now - d.getTime()) / 1000));
  if (sec < 60) return "ahora";
  const min = Math.floor(sec / 60);
  if (min < 60) return `hace ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `hace ${h} h`;
  if (h < 48) return "ayer";
  const days = Math.floor(h / 24);
  if (days < 7) return `hace ${days} días`;
  return formatDay(v);
}

/** Chart tick for a "YYYY-MM-DD" day: day of month, weekday initial (L M X J V S D) and a long label for screen readers. */
export function dayTick(date: string): { day: string; weekday: string; long: string } {
  const d = parse(date);
  if (!d) return { day: "?", weekday: "", long: date };
  const wd = d.getUTCDay();
  return {
    day: String(d.getUTCDate()),
    weekday: WEEKDAY_INITIAL[wd],
    long: `${WEEKDAY[wd]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`,
  };
}

/** Avatar letter: first letter of the name, else of the username, else "?". */
export function initialOf(username: string | null | undefined, name: string | null | undefined): string {
  const src = (name ?? "").trim() || (username ?? "").trim();
  const first = Array.from(src)[0];
  return first ? first.toLocaleUpperCase("es") : "?";
}

export function percentOf(part: number, total: number): number {
  return total > 0 ? Math.round((part / total) * 100) : 0;
}

export function accountStateTone(s: AccountState): Tone {
  return s === "activa" ? "accent" : s === "suspendida" ? "danger" : "neutral";
}

export function entitlementTone(status: string): Tone {
  if (status === "active") return "accent";
  if (status === "canceling" || status === "grace_period" || status === "on_hold" || status === "paused") return "outline";
  return "neutral";
}

export function feedbackStatusTone(status: string): Tone {
  if (status === "nuevo") return "accent";
  if (status === "visto") return "outline";
  return "neutral";
}

const PLAN_LABEL: Record<string, string> = { monthly: "Mensual", annual: "Anual" };

/** Spanish name of a Play plan; unknown values are shown as stored. */
export function planLabel(plan: string): string {
  return PLAN_LABEL[plan] ?? plan;
}

const MONTH_LONG = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

export type AdminAvatar = { src: string | null; preset: number | null };

/** id -> what the app shows for that person: their photo and/or the preset they picked (validated). */
export function avatarMap(
  rows: { id: string; avatar_path: string | null; avatar_updated_at: string | null; avatar_preset: number | null }[] | null | undefined,
): Map<string, AdminAvatar> {
  const m = new Map<string, AdminAvatar>();
  for (const r of rows ?? []) {
    const src = avatarUrl(r.avatar_path, r.avatar_updated_at) || null;
    const preset = isAvatarPreset(r.avatar_preset) ? r.avatar_preset : null;
    if (src || preset !== null) m.set(r.id, { src, preset });
  }
  return m;
}

/** "Hola, Pau": first name, else username, else just "Hola". */
export function greetingFor(fullName: string | null | undefined, username: string | null | undefined): string {
  const who = (fullName ?? "").trim().split(/\s+/)[0] || (username ?? "").trim();
  return who ? `Hola, ${who}` : "Hola";
}

/** "miércoles 9 de diciembre" (UTC). */
export function longDay(ms: number): string {
  const d = new Date(ms);
  return `${WEEKDAY[d.getUTCDay()]} ${d.getUTCDate()} de ${MONTH_LONG[d.getUTCMonth()]}`;
}
