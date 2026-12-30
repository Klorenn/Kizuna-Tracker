import { createMMKV } from "react-native-mmkv";
import type { HoyOutbox, HoySnapshot, Refusal } from "./types";

/**
 * Hoy on this phone (MMKV id `hoy`). Distinct from `cache`, `shell-docs`, `web` and the encrypted auth store.
 * The screen reads this; it is not a fallback for a failed request.
 */

const SNAPSHOT = "snapshot";
const OUTBOX = "outbox";
const PENDING_PHOTO = "pending-photo";
const REFUSALS = "refusals";
/** Older notices are dropped: a long offline week must not fill Hoy. */
const MAX_REFUSALS = 20;

export type PendingPhoto = { userId: string; habitId: string; itemId?: string; day: string; zone: string };

type Store = { getString(key: string): string | undefined; set(key: string, value: string): void; remove(key: string): unknown };
let store: Store | null | undefined;
let generation = 0;
let version = 0;
const listeners = new Set<() => void>();

function disk(): Store | null {
  if (store === undefined) {
    try {
      store = createMMKV({ id: "hoy" }) as unknown as Store;
    } catch {
      store = null;
    }
  }
  return store;
}

function emit() {
  version += 1;
  for (const listener of [...listeners]) listener();
}

/** Bumped by `clearHoy`, so a flush still in flight cannot write the account back after logout. */
export const hoyGeneration = () => generation;

/** Changes with every write, for `useSyncExternalStore`. */
export const outboxVersion = () => version;

export function subscribeHoy(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function plain(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function isSnapshot(value: unknown, userId: string): value is HoySnapshot {
  if (!plain(value) || value.userId !== userId) return false;
  if (typeof value.savedAt !== "string" || typeof value.today !== "string" || typeof value.timeZone !== "string") return false;
  if (!Array.isArray(value.habits) || !Array.isArray(value.items) || !Array.isArray(value.itemChecks)) return false;
  if (!Array.isArray(value.todayCheckins) || !Array.isArray(value.checkins)) return false;
  if (!plain(value.logs) || !plain(value.quantity)) return false;
  if (value.freezes === null) return true;
  return plain(value.freezes) && plain(value.freezes.byHabit) && plain(value.freezes.schedules);
}

function isOutbox(value: unknown, userId: string): value is HoyOutbox {
  return plain(value) && value.userId === userId && Array.isArray(value.ops);
}

function readJson<T>(key: string, userId: string, ok: (value: unknown, userId: string) => value is T): T | null {
  try {
    const raw = disk()?.getString(key);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    return ok(parsed, userId) ? parsed : null;
  } catch {
    return null;
  }
}

/** This user's snapshot, or null when the JSON is broken or belongs to someone else. */
export function readSnapshot(userId: string): HoySnapshot | null {
  return readJson(SNAPSHOT, userId, isSnapshot);
}

export function writeSnapshot(snapshot: HoySnapshot): void {
  const d = disk();
  if (!d) return;
  try {
    d.set(SNAPSHOT, JSON.stringify(snapshot));
  } catch {
    return;
  }
  emit();
}

export function readOutbox(userId: string): HoyOutbox | null {
  return readJson(OUTBOX, userId, isOutbox);
}

/** False when the phone did not keep it. Checked before anyone is told: a listener can send, and change the queue, at once. */
export function writeOutbox(outbox: HoyOutbox): boolean {
  const d = disk();
  if (!d) return false;
  const raw = JSON.stringify(outbox);
  try {
    d.set(OUTBOX, raw);
    if (d.getString(OUTBOX) !== raw) return false;
  } catch {
    return false;
  }
  emit();
  return true;
}

function isPendingPhoto(value: unknown, userId: string): value is PendingPhoto {
  return (
    plain(value) &&
    value.userId === userId &&
    typeof value.habitId === "string" &&
    typeof value.day === "string" &&
    typeof value.zone === "string" &&
    (value.itemId === undefined || typeof value.itemId === "string")
  );
}

export function readPendingPhoto(userId: string): PendingPhoto | null {
  return readJson(PENDING_PHOTO, userId, isPendingPhoto);
}

export function writePendingPhoto(pending: PendingPhoto): void {
  const d = disk();
  if (!d) return;
  try {
    d.set(PENDING_PHOTO, JSON.stringify(pending));
  } catch {
    return;
  }
}

export function clearPendingPhoto(): void {
  try {
    disk()?.remove(PENDING_PHOTO);
  } catch {
    return;
  }
}

function isRefusals(value: unknown, userId: string): value is { userId: string; list: Refusal[] } {
  return plain(value) && value.userId === userId && Array.isArray(value.list);
}

/** Changes of this account that were refused or ran out of time, newest first. */
export function readRefusals(userId: string): Refusal[] {
  return readJson(REFUSALS, userId, isRefusals)?.list ?? [];
}

function writeRefusals(userId: string, list: Refusal[]): void {
  try {
    disk()?.set(REFUSALS, JSON.stringify({ userId, list }));
  } catch {
    return;
  }
  emit();
}

export function addRefusal(userId: string, refusal: Refusal): void {
  writeRefusals(userId, [refusal, ...readRefusals(userId).filter((r) => r.id !== refusal.id)].slice(0, MAX_REFUSALS));
}

export function dismissRefusal(userId: string, id: string): void {
  writeRefusals(userId, readRefusals(userId).filter((r) => r.id !== id));
}

/** Logout: nothing of Hoy stays on the phone. */
export function clearHoy(): void {
  generation += 1;
  try {
    const d = disk();
    d?.remove(SNAPSHOT);
    d?.remove(OUTBOX);
    d?.remove(PENDING_PHOTO);
    d?.remove(REFUSALS);
  } catch {
    // logout still finishes
  }
  emit();
}
