import { localDate } from "@/domain/dates";
import { readSnapshot } from "./store";
import type { HoySnapshot } from "./types";

/**
 * The saved Hoy on the day it is now. Past midnight (profile zone) the habits, steps and history stay and the day starts
 * empty, so a new day opens and takes taps with no network. A clock that runs behind never moves the day back.
 */
export function rollover(snapshot: HoySnapshot, now: Date): HoySnapshot {
  let today: string;
  try {
    today = localDate(now, snapshot.timeZone);
  } catch {
    return snapshot;
  }
  if (today <= snapshot.today) return snapshot;
  return { ...snapshot, today, itemChecks: [], todayCheckins: [], logs: {}, quantity: {} };
}

/** This user's saved Hoy, already on today. */
export function currentSnapshot(userId: string, now: Date = new Date()): HoySnapshot | null {
  const saved = readSnapshot(userId);
  return saved ? rollover(saved, now) : null;
}
