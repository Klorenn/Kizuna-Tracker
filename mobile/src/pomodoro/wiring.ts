import * as Crypto from "expo-crypto";
import * as Notifications from "expo-notifications";
import { Vibration } from "react-native";
import { createMMKV } from "react-native-mmkv";
import { loadPrefs } from "@/lib/pomodoro-core";
import type { Send } from "@/lib/pomodoro-sync";
import { ActionError, actions } from "../api/actions";
import { queryClient } from "../data/wiring";
import { pokeHoySync } from "../hoy/poke";
import { createPomodoroEngine, type PomodoroEngine } from "./engine";
import { habitIdsOf, userScopedStorage, type RawKv } from "./kv";
import { createNotificationScheduler } from "./notifications";

/** The timers on this phone (MMKV id `pomodoro`), every key under its account. In memory when MMKV does not open. */
function open(): { kv: RawKv; clear(): void; degraded: boolean } {
  try {
    const m = createMMKV({ id: "pomodoro" });
    return {
      kv: { get: (k) => m.getString(k) ?? null, set: (k, v) => m.set(k, v), remove: (k) => void m.remove(k), keys: () => m.getAllKeys() },
      clear: () => m.clearAll(),
      degraded: false,
    };
  } catch {
    const m = new Map<string, string>();
    return { kv: { get: (k) => m.get(k) ?? null, set: (k, v) => void m.set(k, v), remove: (k) => void m.delete(k), keys: () => [...m.keys()] }, clear: () => m.clear(), degraded: true };
  }
}
const store = open();
export const storageFor = (userId: string) => userScopedStorage(store.kv, userId);
export const notifications = createNotificationScheduler(Notifications);

const send: Send = async (habitId, block, topic) => {
  try {
    return await actions.tiempo.sendPomodoroBlock(habitId, block, topic);
  } catch (e) {
    const session = e instanceof ActionError && e.kind === "session";
    return { ok: false, error: "", retry: true, ...(session ? { code: "not_authenticated" as const } : {}) };
  }
};

const engines = new Map<string, PomodoroEngine>();
const listeners = new Set<() => void>();
let version = 0;
const changed = () => {
  version += 1;
  for (const l of [...listeners]) l();
};

/** Any timer of this phone changed (Hoy's banner). */
export const subscribeTimers = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
export const timersVersion = () => version;

/** The one engine of a habit: the screen and the banner share it. */
export function engineFor(userId: string, habitId: string, habitName?: string): PomodoroEngine {
  const key = `${userId}/${habitId}`;
  let engine = engines.get(key);
  if (!engine) {
    engine = createPomodoroEngine({
      habitId,
      habitName: habitName ?? "",
      storage: storageFor(userId),
      degraded: store.degraded,
      scheduler: notifications,
      send,
      now: Date.now,
      newId: () => Crypto.randomUUID(),
      onPhaseEnd: () => Vibration.vibrate([0, 200, 100, 200]),
      onCredited: () => {
        void queryClient.invalidateQueries();
        pokeHoySync();
      },
    });
    engine.subscribe(changed);
    engines.set(key, engine);
  }
  if (habitName) engine.rename(habitName);
  return engine;
}

/** The habits of this account with a timer stored on this phone. */
export const storedHabitIds = (userId: string) => habitIdsOf(store.kv, userId);

/** The finished blocks this phone still has, sent once with no screen open. */
export async function sendStoredBlocks(userId: string): Promise<void> {
  for (const habitId of storedHabitIds(userId)) {
    const name = loadPrefs(habitId, storageFor(userId)).habitName;
    await engineFor(userId, habitId, name || undefined).sendNow();
  }
}

/** Logout: no timer, preference or unsent block stays on the phone, and nothing in flight writes one back. */
export function clearPomodoro(): void {
  for (const e of engines.values()) e.stop();
  engines.clear();
  try {
    store.clear();
  } catch {
    // logout still finishes
  }
  changed();
}
