import { onlineManager } from "@tanstack/react-query";
import { useSyncExternalStore } from "react";
import type { CardioInput } from "@/lib/cardio-copy";
import type { PickerBook } from "@/lib/reading-books";
import type { PickerMedia } from "@/app/(app)/series/media-data";
import { overlayToday } from "../hoy/outbox";
import { currentSnapshot } from "../hoy/rollover";
import { readOutbox } from "../hoy/store";
import type { LogOp } from "../hoy/types";
import type { WorkoutDay } from "../workout/data";
import type { CardioDay, DayLog, ReadingDay, TimeDay, WatchDay } from "./data";

/** The check-in of a day marked on this phone and not sent yet: the logs of that day are queued after it. */
export const QUEUED_CHECKIN = "queued";

export type DayKind = "tiempo" | "lectura" | "distancia" | "visto";
export type AnyDay = TimeDay | ReadingDay | CardioDay | WatchDay;
export const LOG_TYPE: Record<DayKind, string> = { tiempo: "time", lectura: "reading", distancia: "cardio", visto: "watch" };

/** What a day screen shows with one queued log on it. */
export function withLog<T>(kind: DayKind | "workout", day: T, { id, entry }: Pick<LogOp, "id" | "entry">): T {
  if (kind === "workout") {
    const d = day as WorkoutDay;
    if (entry.type === "workout") {
      const { draft, place, routineId } = entry;
      return { ...d, log: { ...d.log, initial: draft, initialVenue: place.venue, initialVerified: place.venue === "gym", initialRoutineId: routineId } } as T;
    }
    return entry.type === "clear" && entry.what === "workout" ? ({ ...d, log: { ...d.log, initial: null, initialRoutineId: null } } as T) : day;
  }
  if (kind === "tiempo") {
    const d = day as TimeDay;
    if (entry.type === "time") return { ...d, entry: { minutes: entry.minutes, topic: entry.topic } } as T;
    if (entry.type === "time-add") return { ...d, entry: { minutes: (d.entry?.minutes ?? 0) + entry.minutes, topic: entry.topic ?? d.entry?.topic ?? null } } as T;
    return entry.type === "clear" && entry.what === "time" ? ({ ...d, entry: null } as T) : day;
  }
  if (kind === "lectura") {
    if (entry.type === "reading") return { ...day, entry: { bookId: entry.input.bookId, fromPage: entry.input.fromPage, toPage: entry.input.toPage } };
    return entry.type === "clear" && entry.what === "reading" ? { ...day, entry: null } : day;
  }
  if (kind === "visto") {
    if (entry.type === "watch") {
      const { finished: _, ...values } = entry.input;
      return { ...day, entry: values };
    }
    return entry.type === "clear" && entry.what === "watch" ? { ...day, entry: null } : day;
  }
  const d = day as CardioDay;
  if (entry.type === "cardio-add") return d.entries.some((e) => e.id === id) ? day : ({ ...d, entries: [...d.entries, { id, ...entry.input }] } as T);
  if (entry.type === "cardio") return { ...d, entries: d.entries.map((e) => (e.id === entry.entryId ? { id: e.id, ...entry.input } : e)) } as T;
  if (entry.type === "cardio-clear") return { ...d, entries: d.entries.filter((e) => e.id !== entry.entryId) } as T;
  return day;
}

const queuedOn = (userId: string, habitId: string, date: string) =>
  (readOutbox(userId)?.ops ?? []).filter((op): op is LogOp => op.kind === "log" && op.habitId === habitId && op.day === date);

/** A day as the server answered it, plus what this phone still has to send. */
export function withQueue<T>(kind: DayKind | "workout", userId: string, habitId: string, date: string, day: T): T {
  return queuedOn(userId, habitId, date).reduce((d, op) => withLog(kind, d, op), day);
}

/** Hoy's row of the habit as it is now, taps included; only for today. */
export function rowOn(userId: string, habitId: string, date: string) {
  const snapshot = currentSnapshot(userId);
  if (!snapshot || snapshot.today !== date) return null;
  const row = overlayToday(snapshot, readOutbox(userId)?.ops ?? []).rows.find((r) => r.id === habitId);
  return row ? { row, snapshot } : null;
}

/** The check-in the copy knows, or the one that waits on this phone. */
export const checkinOn = (userId: string, habitId: string, date: string, known: string | null): string | null =>
  known ?? (rowOn(userId, habitId, date)?.row.done ? QUEUED_CHECKIN : null);

/** Nothing saved and no way to read it now: a phone that knows it is offline does not wait for the read to fail. */
export function useUnread(saved: { data: unknown; failed: boolean }): boolean {
  const online = useSyncExternalStore((change) => onlineManager.subscribe(change), () => onlineManager.isOnline());
  return saved.data === undefined && (saved.failed || !online);
}

export type Picker = { books?: PickerBook[]; media?: PickerMedia[] };
export type LastOutings = Record<string, CardioInput>;

/**
 * Today's screen for a day this phone never read: from Hoy's copy and the saved lists. Undefined when the server already has
 * a log for it that this phone only knows by its summary: an empty form would write over it.
 */
export function offlineDay(kind: DayKind, userId: string, habitId: string, date: string, picker: Picker | undefined): AnyDay | undefined {
  const found = rowOn(userId, habitId, date);
  if (!found || found.row.logType !== LOG_TYPE[kind]) return undefined;
  const { row, snapshot } = found;
  const sent = (snapshot.logs[habitId] ?? []).find((l) => l.kind === LOG_TYPE[kind]);
  const base: DayLog & { tracks: boolean } = { habitId, name: row.name, preset: row.preset, date, today: date, zone: snapshot.timeZone, checkinId: row.done ? QUEUED_CHECKIN : null, tracks: true };
  if (kind === "tiempo") return withQueue(kind, userId, habitId, date, { ...base, entry: sent?.kind === "time" ? { minutes: sent.minutes, topic: sent.topic } : null });
  if (sent) return undefined;
  if (kind === "distancia") return withQueue(kind, userId, habitId, date, { ...base, entries: [] });
  if (kind === "lectura") return picker?.books ? withQueue(kind, userId, habitId, date, { ...base, entry: null, books: picker.books }) : undefined;
  return picker?.media ? withQueue(kind, userId, habitId, date, { ...base, entry: null, media: picker.media }) : undefined;
}
