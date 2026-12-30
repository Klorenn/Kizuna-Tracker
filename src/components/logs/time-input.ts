import { parseDuration } from "@/domain/time";

/** Modes, titles and checks of the time form. Pure: shared by the web and the native app. */
export type TimeSheetMode =
  | { kind: "checkin"; habitId: string }
  | { kind: "add"; habitId: string }
  | { kind: "edit"; checkinId: string; entry: { minutes: number; topic: string | null } | null };

/** The link to the measuring screen (it opens in the last mode used, so it names none). */
export const MEASURE_LINK_TEXT = "Medir tiempo";

export const QUICK_TIMES = [
  { label: "15 min", minutes: 15 },
  { label: "30 min", minutes: 30 },
  { label: "45 min", minutes: 45 },
  { label: "1 h", minutes: 60 },
] as const;

/** What to tell the user when Horas / Minutos do not make a valid time; null when they do. */
export function timeInputError(h: string, m: string): string | null {
  if (parseDuration(h, m) !== null) return null;
  const hs = h.trim();
  const ms = m.trim();
  if (/[.,]/.test(hs) || /[.,]/.test(ms)) return "Usa números enteros: 1 h 30 min en lugar de 1,5 h.";
  if ((hs !== "" && !/^\d+$/.test(hs)) || (ms !== "" && !/^\d+$/.test(ms))) return "Escribe solo números.";
  const minutes = Number(ms === "" ? 0 : ms);
  if (minutes > 59) {
    const hh = Math.floor(minutes / 60);
    const mm = minutes % 60;
    const suggestion = mm === 0 ? `${hh} h` : `${hh} h ${mm} min`;
    return `Los minutos van de 0 a 59. Para ${minutes} min escribe ${suggestion}.`;
  }
  return "El tiempo va de 1 minuto a 24 horas.";
}

export function timeTitle(mode: TimeSheetMode): string {
  if (mode.kind === "checkin") return "¿Cuánto rato?";
  if (mode.kind === "add") return "Sumar tiempo";
  return mode.entry ? "Editar tiempo" : "Añadir tiempo";
}
