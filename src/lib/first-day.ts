import type { PresetKey } from "@/domain/presets";

/** The one-tap starters on an empty Hoy: existing presets, nothing new in the domain. */
export const QUICK_START_PRESETS: readonly PresetKey[] = ["water", "read", "walk", "sleep", "study", "gym"];

/** localStorage flag: the first-check-in celebration was already shown on this device. */
export const FIRST_CHECKIN_KEY = "kizuna:first-checkin-seen";

/**
 * The account's first check-in: every check-in it has ever made happened today (so a remount after a photo
 * check-in still celebrates, and an old account with one new check-in does not). A count that could not be
 * read (null) never celebrates; neither does a stored "seen" flag.
 */
export function shouldCelebrateFirstCheckin(input: {
  totalCheckins: number | null;
  todayCheckins: number;
  seen: string | null;
}): boolean {
  if (input.seen !== null || input.totalCheckins === null) return false;
  return input.todayCheckins >= 1 && input.totalCheckins === input.todayCheckins;
}

/** "Empieza con Kizuna" waits while the quick start takes the screen (no habits yet). */
export function shouldShowFirstRunCard(input: { habitCount: number; stepsLeft: boolean }): boolean {
  return input.habitCount > 0 && input.stepsLeft;
}
