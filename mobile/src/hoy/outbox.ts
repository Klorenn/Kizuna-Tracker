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
import type { CheckOp, HoySnapshot, ItemOp, Op, QuantityOp } from "./types";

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
  if (!isQuantity(op)) return [...ops];
  if (op.op === "add") return [...ops, op];
  const pending = ops.find((e) => isQuantity(e) && e.op === "add" && e.entryId === op.entryId);
  if (pending) return ops.filter((e) => e !== pending);
  if (ops.some((e) => isQuantity(e) && e.op === "remove" && e.entryId === op.entryId)) return [...ops];
  return [...ops, op];
}

/** Snapshot plus today's queued ops, through the same math as the server. Ops from another day are not painted. */
export function overlayToday(snapshot: HoySnapshot, ops: readonly Op[]): { rows: TodayRow[] } {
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
