import type { StreakInfo } from "@/app/(app)/habitos/[id]/foto/actions";
import { localDate } from "@/domain/dates";
import type { TodayRow } from "@/domain/today";
import { enqueue, overlayToday, queuedPhoto } from "../hoy/outbox";
import { forgetPhoto } from "../hoy/photo";
import { currentSnapshot } from "../hoy/rollover";
import { readOutbox, writeOutbox } from "../hoy/store";
import type { PhotoTarget } from "./data";

/** The photo screen from Hoy's own copy, so it opens with no network. Undefined: that copy does not know the habit. */
export function localPhotoTarget(userId: string, habitId: string, paso?: string): PhotoTarget | undefined {
  const snapshot = currentSnapshot(userId);
  const habit = snapshot?.habits.find((h) => h.id === habitId);
  if (!snapshot || !habit) return undefined;
  if (paso ? !snapshot.items.some((i) => i.id === paso && i.habit_id === habitId) : !habit.requires_photo) return undefined;
  return { habitId, itemId: paso ?? null, name: habit.name, preset: habit.preset ?? null, logType: habit.log_type ?? "none", timeZone: snapshot.timeZone };
}

/** The habit as Hoy shows it now, with what waits to be sent. */
function rowNow(userId: string, habitId: string): TodayRow | undefined {
  const snapshot = currentSnapshot(userId);
  return snapshot ? overlayToday(snapshot, readOutbox(userId)?.ops ?? []).rows.find((r) => r.id === habitId) : undefined;
}

function streakOf(row: TodayRow | undefined): StreakInfo {
  if (!row) return { ok: false, error: "" };
  const { streak, frequency } = row;
  if (frequency.type === "weekly") return { ok: true, streak, unit: streak === 1 ? "semana" : "semanas", weekly: { count: row.weekCount, target: frequency.target } };
  return { ok: true, streak, unit: streak === 1 ? "día" : "días", weekly: null };
}

/** Queues the stored JPEG in Hoy's outbox, which sends it now or when there is network. `created`: this photo checked something in. */
export function queueProofPhoto(userId: string, target: PhotoTarget, uri: string): { created: boolean; streak: StreakInfo; day: string } {
  const { habitId, itemId, timeZone: zone } = target;
  const day = localDate(new Date(), zone);
  const before = rowNow(userId, habitId);
  const done = itemId ? before?.items.find((i) => i.id === itemId)?.checked : before?.done;
  const ops = readOutbox(userId)?.ops ?? [];
  const previous = queuedPhoto(ops, habitId, itemId ?? undefined, day);
  writeOutbox({ userId, ops: enqueue(ops, { kind: "photo", habitId, uri, day, zone, op: "check", ...(itemId ? { itemId } : {}) }) });
  if (previous && previous.uri !== uri) void forgetPhoto(previous.uri);
  return { created: !done, streak: streakOf(rowNow(userId, habitId)), day };
}
