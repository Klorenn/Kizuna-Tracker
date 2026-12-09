import type { LogType } from "@/domain/logs";
import type { LocalDate } from "@/domain/types";
import { logEntryHref, type EntryLogType } from "@/lib/log-text";

const ENTRY = new Set<LogType>(["reading", "workout", "time", "watch", "cardio"]);

export type DayRegister = { href: string; label: string; needsCheckin: boolean };

/**
 * What an empty today offers from the calendar day, so the gym (or any log) can be
 * registered without opening the habit page first. Past days stay closed: a check-in
 * that already exists uses "Registrar entrenamiento" / "Editar" on that day's row.
 */
export function dayRegisterTarget(
  habit: { id: string; logType?: LogType; requiresPhoto?: boolean },
  date: LocalDate,
  today: LocalDate,
): DayRegister | null {
  if (date !== today) return null;
  if (habit.requiresPhoto) {
    return {
      href: `/habitos/${habit.id}/foto`,
      label: habit.logType === "workout" ? "Registrar el gym" : "Registrar con foto",
      needsCheckin: false,
    };
  }
  if (habit.logType && ENTRY.has(habit.logType)) {
    return {
      href: logEntryHref(habit.id, habit.logType as EntryLogType, date),
      label: habit.logType === "workout" ? "Registrar entrenamiento" : "Añadir registro",
      needsCheckin: true,
    };
  }
  return null;
}
