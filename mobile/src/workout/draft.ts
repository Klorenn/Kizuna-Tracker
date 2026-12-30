import { createMMKV } from "react-native-mmkv";
import type { Venue } from "@/domain/gym-place";
import type { WorkoutFields } from "@/lib/workout-form";

/**
 * A workout being typed (MMKV id `workout-drafts`), one per account and check-in, so leaving the screen or a killed app
 * loses nothing. `base` is the saved workout it started from: if that changed meanwhile (edited on the web), the draft is
 * dropped instead of overwriting it.
 */
export type WorkoutInput = { fields: WorkoutFields; venue: Venue; routineId: string | null };
type Stored = WorkoutInput & { base: string };

let store: ReturnType<typeof createMMKV> | null | undefined;
function disk() {
  if (store === undefined) {
    try {
      store = createMMKV({ id: "workout-drafts" });
    } catch {
      store = null;
    }
  }
  return store;
}
const key = (userId: string, checkinId: string) => `${userId}:${checkinId}`;

export function readDraft(userId: string, checkinId: string, base: string): WorkoutInput | null {
  try {
    const d = JSON.parse(disk()?.getString(key(userId, checkinId)) ?? "null") as Stored | null;
    if (!d) return null;
    if (d.base === base && Array.isArray(d.fields?.dayTypes) && Array.isArray(d.fields.exercises)) return { fields: d.fields, venue: d.venue === "gym" ? "gym" : "home", routineId: d.routineId ?? null };
  } catch {
    // unreadable: gone below
  }
  dropDraft(userId, checkinId);
  return null;
}

export function writeDraft(userId: string, checkinId: string, base: string, input: WorkoutInput): void {
  try {
    disk()?.set(key(userId, checkinId), JSON.stringify({ ...input, base } satisfies Stored));
  } catch {
    // the screen still has it
  }
}

export function dropDraft(userId: string, checkinId: string): void {
  try {
    disk()?.remove(key(userId, checkinId));
  } catch {
    // nothing stored
  }
}

/** Logout: no draft of this account stays on the phone. */
export function clearWorkoutDrafts(): void {
  try {
    disk()?.clearAll();
  } catch {
    // logout still finishes
  }
}
