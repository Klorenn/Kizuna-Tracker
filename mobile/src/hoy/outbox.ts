import { buildToday, type TodayRow } from "@/domain/today";
import {
  applyCheckin,
  applyItem,
  applyQuantityEntry,
  removeCheckin,
  removeItem,
  removeQuantityEntry,
  type OptimisticState,
} from "@/domain/today-optimistic";
import type { CheckOp, HoySnapshot, ItemOp, Op, PhotoOp, QuantityOp } from "./types";

/**
 * The native outbox. Same fusion as the web queues, copied here so Hoy does not import them:
 * one check per habit and day, one step per item and day, and the opposite cancels.
 * Each quantity add keeps its entryId. Removing an add that is still queued drops it
 * and does not leave a remove (that sum never reached the server).
 */

function isCheck(op: Op): op is CheckOp {
  return op.kind === "check";
}
function isItem(op: Op): op is ItemOp {
  return op.kind === "item";
}
function isQuantity(op: Op): op is QuantityOp {
  return op.kind === "quantity";
}
function isPhoto(op: Op): op is PhotoOp {
  return op.kind === "photo";
}

function samePhoto(a: PhotoOp, b: PhotoOp): boolean {
  return a.day === b.day && a.habitId === b.habitId && (a.itemId ?? "") === (b.itemId ?? "");
}

/** The queued proof photo for this habit or step, if it has not been sent yet. */
export function queuedPhoto(ops: readonly Op[], habitId: string, itemId: string | undefined, day: string): PhotoOp | null {
  return ops.find((op): op is PhotoOp => isPhoto(op) && op.habitId === habitId && (op.itemId ?? "") === (itemId ?? "") && op.day === day) ?? null;
}

/** Drops a queued proof photo. The JPEG is the caller's to delete. */
export function dropPhoto(ops: readonly Op[], habitId: string, itemId: string | undefined, day: string): { ops: Op[]; dropped: PhotoOp | null } {
  const dropped = queuedPhoto(ops, habitId, itemId, day);
  if (!dropped) return { ops: [...ops], dropped: null };
  return { ops: ops.filter((op) => op !== dropped), dropped };
}

export function enqueue(ops: readonly Op[], op: Op): Op[] {
  if (isCheck(op)) {
    const existing = ops.find((e) => isCheck(e) && e.habitId === op.habitId && e.day === op.day);
    const rest = ops.filter((e) => e !== existing);
    if (existing && isCheck(existing) && existing.op !== op.op) return rest;
    return [...rest, op];
  }
  if (isItem(op)) {
    const existing = ops.find((e) => isItem(e) && e.itemId === op.itemId && e.day === op.day);
    const rest = ops.filter((e) => e !== existing);
    if (existing && isItem(existing) && existing.op !== op.op) return rest;
    return [...rest, op];
  }
  if (isPhoto(op)) {
    const rest = ops.filter((e) => !(isPhoto(e) && samePhoto(e, op)));
    return [...rest, op];
  }
  if (!isQuantity(op)) return [...ops];
  if (op.op === "add") return [...ops, op];
  const pending = ops.find((e) => isQuantity(e) && e.op === "add" && e.entryId === op.entryId);
  if (pending) return ops.filter((e) => e !== pending);
  if (ops.some((e) => isQuantity(e) && e.op === "remove" && e.entryId === op.entryId)) return [...ops];
  return [...ops, op];
}

/** Snapshot plus today's queued ops, through the same math as the server. Ops from another day are not painted. */
export function overlayToday(
  snapshot: HoySnapshot,
  ops: readonly Op[],
): { rows: TodayRow[]; doneCount: number; total: number; bestDailyStreak: number } {
  let state: OptimisticState = {
    today: snapshot.today,
    habits: snapshot.habits,
    items: snapshot.items,
    itemChecks: snapshot.itemChecks,
    todayCheckins: snapshot.todayCheckins,
    checkins: snapshot.checkins,
    todayLogs: { logs: snapshot.logs, quantity: snapshot.quantity },
  };
  for (const op of ops) {
    if (op.day !== snapshot.today) continue;
    if (isCheck(op)) state = op.op === "check" ? applyCheckin(state, op.habitId, `optimistic-${op.habitId}`) : removeCheckin(state, op.habitId);
    else if (isItem(op)) state = op.op === "check" ? applyItem(state, op.itemId, snapshot.savedAt) : removeItem(state, op.itemId);
    else if (isQuantity(op)) {
      state = op.op === "add" ? applyQuantityEntry(state, op.habitId, op.entryId, op.amount, snapshot.savedAt) : removeQuantityEntry(state, op.entryId);
    } else if (isPhoto(op)) {
      state = op.itemId ? applyItem(state, op.itemId, snapshot.savedAt) : applyCheckin(state, op.habitId, `optimistic-photo-${op.habitId}`);
    }
  }
  const freezes = snapshot.freezes;
  return buildToday({
    habits: state.habits,
    items: state.items,
    checkins: state.checkins,
    itemChecks: state.itemChecks,
    logs: state.todayLogs?.logs,
    quantity: state.todayLogs?.quantity,
    frozen: new Map(Object.entries(freezes?.byHabit ?? {})),
    schedules: new Map(Object.entries(freezes?.schedules ?? {})),
    today: snapshot.today,
    timeZone: snapshot.timeZone,
  });
}
