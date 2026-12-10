import { isAdminUser } from "@/lib/client-errors/admin";

/**
 * Owner-controlled app settings (public.app_settings, one row). Pure helpers shared by the admin page,
 * the (app) layout, sign-up and their tests. The cached server read lives in app-settings.server.ts.
 */

export type AnnouncementTone = "info" | "warning";

export type PublicSettings = {
  announcementText: string | null;
  announcementTone: AnnouncementTone;
  announcementActive: boolean;
  maintenance: boolean;
  maintenanceMessage: string | null;
  signupsOpen: boolean;
  minAndroidVersion: string | null;
};

/** What every reader uses when the settings cannot be read: no banner, no maintenance block, sign-ups allowed. */
export const FAIL_OPEN_SETTINGS: PublicSettings = Object.freeze({
  announcementText: null,
  announcementTone: "info",
  announcementActive: false,
  maintenance: false,
  maintenanceMessage: null,
  signupsOpen: true,
  minAndroidVersion: null,
}) as PublicSettings;

export const SETTINGS_TEXT_MAX = 200;
export const SEMVER_RE = /^\d{1,4}\.\d{1,4}\.\d{1,4}$/;
export const SIGNUPS_CLOSED_ERROR = "Los registros están cerrados por ahora.";
export const APP_SETTINGS_TAG = "app-settings";

const str = (v: unknown): string | null => (typeof v === "string" && v.trim() !== "" ? v : null);

/** get_app_settings() row (or the table row) -> settings. Anything not strictly valid falls back to FAIL_OPEN. */
export function publicSettingsFrom(raw: unknown): PublicSettings {
  const row = Array.isArray(raw) ? raw[0] : raw;
  if (!row || typeof row !== "object") return { ...FAIL_OPEN_SETTINGS };
  const r = row as Record<string, unknown>;
  const min = str(r.min_android_version);
  return {
    announcementText: str(r.announcement_text),
    announcementTone: r.announcement_tone === "warning" ? "warning" : "info",
    announcementActive: r.announcement_active === true,
    maintenance: r.maintenance === true,
    maintenanceMessage: str(r.maintenance_message),
    signupsOpen: r.signups_open !== false,
    minAndroidVersion: min && SEMVER_RE.test(min) ? min : null,
  };
}

export function activeAnnouncement(s: PublicSettings): { text: string; tone: AnnouncementTone } | null {
  return s.announcementActive && s.announcementText ? { text: s.announcementText, tone: s.announcementTone } : null;
}

/** Maintenance blocks the (app) area for everyone except admins. */
export function maintenanceBlocks(s: PublicSettings, isAdmin: boolean): boolean {
  return s.maintenance && !isAdmin;
}

/** Only maintenance needs to know who is looking (admins pass); otherwise skip the auth call. */
export function needsUserForGate(s: PublicSettings): boolean {
  return s.maintenance;
}

/** What the (app) layout renders: the full-screen block, the admin pill, the announcement banner. */
export function appGate(
  s: PublicSettings,
  userId: string | null | undefined,
  allowlist: string | undefined,
): { block: boolean; pill: boolean; announcement: { text: string; tone: AnnouncementTone } | null } {
  const isAdmin = s.maintenance ? isAdminUser(userId, allowlist) : false;
  return { block: maintenanceBlocks(s, isAdmin), pill: s.maintenance && isAdmin, announcement: activeAnnouncement(s) };
}

/** localStorage key for a dismissed announcement: a new text shows again. */
export function announcementDismissKey(text: string): string {
  let h = 5381;
  for (let i = 0; i < text.length; i++) h = ((h * 33) ^ text.charCodeAt(i)) >>> 0;
  return `kizuna:aviso:${h.toString(36)}`;
}

export type SettingsFormCode = "invalid" | "announcement_empty" | "confirm_needed";

function optionalText(fd: FormData, key: string): string | null | undefined {
  const v = fd.get(key);
  if (v === null) return null;
  if (typeof v !== "string") return undefined;
  const t = v.trim();
  if (t === "") return null;
  return t.length <= SETTINGS_TEXT_MAX ? t : undefined;
}

/**
 * Admin form -> settings. Checkboxes send "on" or nothing. Turning maintenance ON needs the ConfirmSubmit
 * step (confirm=on) unless it was already on.
 */
export function parseSettingsForm(
  fd: FormData,
  opts: { maintenanceWasOn?: boolean } = {},
): { ok: true; value: PublicSettings } | { ok: false; code: SettingsFormCode } {
  const announcementText = optionalText(fd, "announcementText");
  const maintenanceMessage = optionalText(fd, "maintenanceMessage");
  const tone = fd.get("announcementTone") ?? "info";
  const rawMin = fd.get("minAndroidVersion");
  const min = typeof rawMin === "string" ? rawMin.trim() : "";
  if (announcementText === undefined || maintenanceMessage === undefined) return { ok: false, code: "invalid" };
  if (tone !== "info" && tone !== "warning") return { ok: false, code: "invalid" };
  if (min !== "" && !SEMVER_RE.test(min)) return { ok: false, code: "invalid" };
  const announcementActive = fd.get("announcementActive") === "on";
  const maintenance = fd.get("maintenance") === "on";
  if (announcementActive && !announcementText) return { ok: false, code: "announcement_empty" };
  if (maintenance && !opts.maintenanceWasOn && fd.get("confirm") !== "on") return { ok: false, code: "confirm_needed" };
  return {
    ok: true,
    value: {
      announcementText,
      announcementTone: tone,
      announcementActive,
      maintenance,
      maintenanceMessage,
      signupsOpen: fd.get("signupsOpen") === "on",
      minAndroidVersion: min === "" ? null : min,
    },
  };
}

/** Short audit line of what changed ("Aviso: activado, texto · Registros: cerrados"), or null when nothing did. */
export function settingsChangeDetail(prev: PublicSettings, next: PublicSettings): string | null {
  const parts: string[] = [];
  const aviso: string[] = [];
  if (prev.announcementActive !== next.announcementActive) aviso.push(next.announcementActive ? "activado" : "desactivado");
  if (prev.announcementText !== next.announcementText) aviso.push("texto");
  if (prev.announcementTone !== next.announcementTone) aviso.push("tono");
  if (aviso.length) parts.push(`Aviso: ${aviso.join(", ")}`);
  const mant: string[] = [];
  if (prev.maintenance !== next.maintenance) mant.push(next.maintenance ? "activado" : "desactivado");
  if (prev.maintenanceMessage !== next.maintenanceMessage) mant.push("mensaje");
  if (mant.length) parts.push(`Mantenimiento: ${mant.join(", ")}`);
  if (prev.signupsOpen !== next.signupsOpen) parts.push(`Registros: ${next.signupsOpen ? "abiertos" : "cerrados"}`);
  if (prev.minAndroidVersion !== next.minAndroidVersion) parts.push(`Android mín.: ${next.minAndroidVersion ?? "ninguna"}`);
  return parts.length ? parts.join(" · ").slice(0, 200) : null;
}

/** "https://abcd.supabase.co" -> "abcd.supabase.co" (host only, never a key or path). */
export function supabaseProjectHost(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    return new URL(url).host || null;
  } catch {
    return null;
  }
}

export type SettingsCode = SettingsFormCode | "saved" | "unchanged" | "failed" | "audit_failed";

export const SETTINGS_MESSAGES: Record<SettingsCode, string> = {
  saved: "Ajustes guardados.",
  unchanged: "No había cambios que guardar.",
  invalid: "Revisa los datos: textos de hasta 200 caracteres y versión con formato 1.2.3.",
  announcement_empty: "Escribe el texto del aviso antes de activarlo.",
  confirm_needed: "Confirma que quieres activar el modo mantenimiento.",
  failed: "No se pudieron guardar los ajustes. Inténtalo de nuevo.",
  audit_failed: "Los ajustes se guardaron, pero no se pudo registrar el cambio.",
};

/** Copy for a known code, else null (never echo arbitrary query-string text). */
export function settingsMessage(v: unknown): string | null {
  const raw = Array.isArray(v) ? v[0] : v;
  return typeof raw === "string" && Object.hasOwn(SETTINGS_MESSAGES, raw) ? SETTINGS_MESSAGES[raw as SettingsCode] : null;
}
