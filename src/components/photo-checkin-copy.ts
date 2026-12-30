import type { StreakInfo } from "@/app/(app)/habitos/[id]/foto/actions";
import { safeTimeZone } from "@/domain/dates";

/** Texts of the photo check-in. Pure: shared by the web and the native app. */

/** "jue 18 dic · 15:04", in the profile's zone. */
export function photoStamp(now: Date, timeZone: string): string {
  const zone = safeTimeZone(timeZone);
  const day = new Intl.DateTimeFormat("es-CL", { weekday: "short", day: "numeric", month: "short", timeZone: zone }).format(now);
  const hour = new Intl.DateTimeFormat("es-CL", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: zone }).format(now);
  return `${day.replace(/\./g, "")} · ${hour}`;
}

/** What "Entrenamiento cumplido" says about the streak. */
export function workoutDoneCopy(info: StreakInfo): { streakLabel: string | null; note: string } {
  let streakLabel: string | null = null;
  if (info.ok) {
    if (info.streak > 0) streakLabel = `Racha de ${info.streak} ${info.unit}`;
    else if (info.weekly) streakLabel = `${info.weekly.count} de ${info.weekly.target} esta semana`;
  }
  const note = info.ok && info.weekly
    ? `Hecho. Vas ${info.weekly.count} de ${info.weekly.target} esta semana.`
    : "Hecho. Mañana toca de nuevo.";
  return { streakLabel, note };
}
