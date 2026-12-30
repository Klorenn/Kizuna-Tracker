import { createMMKV } from "react-native-mmkv";
import type { Venue } from "@/domain/gym-place";
import type { WorkoutDraft } from "@/domain/logs";
import { fieldsFromDraft, type WorkoutFields } from "@/lib/workout-form";

/**
 * A workout being typed (MMKV id `workout-drafts`), one per account, habit and day, so leaving the screen or a killed app
 * loses nothing. `base` is the saved workout it started from: if that changed meanwhile (edited on the web), the draft is
 * dropped instead of overwriting it.
 */
export type WorkoutInput = { fields: WorkoutFields; venue: Venue; routineId: string | null };
/** `base: null`: a workout the server refused after the screen closed; it opens whatever is saved. */
type Stored = WorkoutInput & { base: string | null };
export const draftKey = (habitId: string, day: string) => `${habitId}/${day}`;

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
const key = (userId: string, slot: string) => `${userId}:${slot}`;

export function readDraft(userId: string, slot: string, base: string): WorkoutInput | null {
  try {
    const d = JSON.parse(disk()?.getString(key(userId, slot)) ?? "null") as Stored | null;
    if (!d) return null;
    if ((d.base === base || d.base === null) && Array.isArray(d.fields?.dayTypes) && Array.isArray(d.fields.exercises)) return { fields: d.fields, venue: d.venue === "gym" ? "gym" : "home", routineId: d.routineId ?? null };
  } catch {
    // unreadable: gone below
  }
  dropDraft(userId, slot);
  return null;
}

export function writeDraft(userId: string, slot: string, base: string, input: WorkoutInput): void {
  try {
    disk()?.set(key(userId, slot), JSON.stringify({ ...input, base } satisfies Stored));
  } catch {
    // the screen still has it
  }
}

export function dropDraft(userId: string, slot: string): void {
  try {
    disk()?.remove(key(userId, slot));
  } catch {
    // nothing stored
  }
}

/** A queued workout that came back refused: its screen opens with it, so nothing typed is lost. */
export function keepRefusedWorkout(userId: string, habitId: string, day: string, w: { draft: WorkoutDraft; place: { venue: Venue }; routineId: string | null }): void {
  try {
    disk()?.set(key(userId, draftKey(habitId, day)), JSON.stringify({ fields: fieldsFromDraft(w.draft), venue: w.place.venue, routineId: w.routineId, base: null } satisfies Stored));
  } catch {
    // the notice still says it was not saved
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
