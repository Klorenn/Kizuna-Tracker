import { pagesRead, type TodayLog } from "@/domain/logs";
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
import type { CheckOp, HoySnapshot, ItemOp, LogEntry, LogOp, Op, PhotoOp, QuantityOp } from "./types";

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

function isLog(op: Op): op is LogOp {
  return op.kind === "log";
}

/** A day that is no longer done keeps no detail: what was not sent yet goes with it, as the server's cascade does. */
function withoutLogs(ops: readonly Op[], habitId: string, day: string): Op[] {
  return ops.filter((op) => !(isLog(op) && op.habitId === habitId && op.day === day && !op.tried));
}

const familyOf = (e: LogEntry) => (e.type === "clear" ? e.what : e.type === "time-add" ? "time" : e.type);

/** One value per day replaces what was still waiting; sums pile up; an outing that never left the phone is edited in place. */
function enqueueLog(ops: readonly Op[], op: LogOp): Op[] {
  const { entry } = op;
  if (entry.type === "time-add" || entry.type === "cardio-add") return [...ops, op];
  if (entry.type === "cardio" || entry.type === "cardio-clear") {
    const added = ops.find((e): e is LogOp => isLog(e) && e.id === entry.entryId && e.entry.type === "cardio-add");
    if (added && !added.tried) {
      if (entry.type === "cardio-clear") return ops.filter((e) => e !== added);
      return ops.map((e) => (e === added ? { ...added, entry: { type: "cardio-add", input: entry.input } } : e));
    }
    const rest = ops.filter((e) => !(isLog(e) && !e.tried && e.entry.type === "cardio" && e.entry.entryId === entry.entryId));
    return [...rest, op];
  }
  const family = familyOf(entry);
  return [...ops.filter((e) => !(isLog(e) && !e.tried && e.habitId === op.habitId && e.day === op.day && familyOf(e.entry) === family)), op];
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
  return { ops: withoutLogs(ops.filter((op) => op !== dropped), habitId, day), dropped };
}

/** The last op that matches, from the end: after a sent op, only the newest one can still be fused. */
function lastOf(ops: readonly Op[], match: (op: Op) => boolean): Op | null {
  for (let i = ops.length - 1; i >= 0; i -= 1) if (match(ops[i])) return ops[i];
  return null;
}

/** Same intent twice stays one; the opposite of an op that never left the phone cancels it; otherwise it goes after. */
function fuse(ops: readonly Op[], op: CheckOp | ItemOp, match: (op: Op) => boolean): Op[] {
  const last = lastOf(ops, match);
  if (!last) return [...ops, op];
  if (last.op === op.op) return [...ops];
  return last.tried ? [...ops, op] : ops.filter((e) => e !== last);
}

export function enqueue(ops: readonly Op[], op: Op): Op[] {
  if (isLog(op)) return enqueueLog(ops, op);
  if ((isCheck(op) || isItem(op)) && op.op === "undo") ops = withoutLogs(ops, op.habitId, op.day);
  if (isCheck(op)) return fuse(ops, op, (e) => isCheck(e) && e.habitId === op.habitId && e.day === op.day);
  if (isItem(op)) return fuse(ops, op, (e) => isItem(e) && e.itemId === op.itemId && e.day === op.day);
  if (isPhoto(op)) {
    // in its place: what was logged on that day after the photo must still go after it
    const at = ops.findIndex((e) => isPhoto(e) && samePhoto(e, op));
    return at === -1 ? [...ops, op] : ops.map((e, i) => (i === at ? op : e));
  }
  if (!isQuantity(op)) return [...ops];
  if (op.op === "add") return [...ops, op];
  const pending = ops.find((e) => isQuantity(e) && e.op === "add" && e.entryId === op.entryId);
  if (pending && !pending.tried) return ops.filter((e) => e !== pending);
  if (ops.some((e) => isQuantity(e) && e.op === "remove" && e.entryId === op.entryId)) return [...ops];
  return [...ops, op];
}

const DAY_MS = 86_400_000;
const isYesterday = (day: string, today: string) => Date.parse(today) - Date.parse(day) === DAY_MS;

type CardioLog = Extract<TodayLog, { kind: "cardio" }>;

/** Today's logs of one habit after an op, for Hoy's line. */
function applyLog(logs: readonly TodayLog[], entry: LogEntry): TodayLog[] {
  const kind = entry.type === "clear" ? entry.what : entry.type === "time-add" ? "time" : entry.type.startsWith("cardio") ? "cardio" : (entry.type as "time" | "reading" | "watch" | "workout");
  const rest = logs.filter((l) => l.kind !== kind);
  const found = logs.find((l) => l.kind === kind);
  switch (entry.type) {
    case "clear":
      return rest;
    case "time":
      return [...rest, { kind: "time", minutes: entry.minutes, topic: entry.topic }];
    case "time-add": {
      const t = found?.kind === "time" ? found : null;
      return [...rest, { kind: "time", minutes: (t?.minutes ?? 0) + entry.minutes, topic: entry.topic ?? t?.topic ?? null }];
    }
    case "reading":
      return [...rest, { kind: "reading", pages: pagesRead(entry.input), bookTitle: entry.title }];
    case "watch":
      return [...rest, { kind: "watch", title: entry.title, mediaKind: entry.mediaKind, episodes: entry.input.episodes, minutes: entry.input.minutes, completed: entry.input.completed }];
    case "workout":
      return [...rest, { kind: "workout", dayTypes: entry.draft.dayTypes, exerciseCount: entry.draft.exercises.length }];
    default: {
      const entries: CardioLog["entries"] = found?.kind === "cardio" ? [...found.entries] : [];
      if (entry.type !== "cardio-add") {
        const at = entries.findIndex((e) => e.kind === entry.was.kind && e.distanceM === entry.was.distanceM && e.durationS === entry.was.durationS);
        if (at === -1) return [...logs];
        entries.splice(at, 1);
      }
      if (entry.type !== "cardio-clear") entries.push({ kind: entry.input.kind, distanceM: entry.input.distanceM, durationS: entry.input.durationS });
      return entries.length ? [...rest, { kind: "cardio", entries }] : rest;
    }
  }
}

/**
 * One op on a snapshot, through the same reducers as the server's math. A check of yesterday changes only the history
 * (the streak); any other op of another day changes nothing.
 */
export function applyOp(snapshot: HoySnapshot, op: Op): HoySnapshot {
  if (op.day !== snapshot.today) {
    if (!isCheck(op) || !isYesterday(op.day, snapshot.today)) return snapshot;
    const rest = snapshot.checkins.filter((c) => !(c.habit_id === op.habitId && c.local_date === op.day));
    return { ...snapshot, checkins: op.op === "check" ? [...rest, { habit_id: op.habitId, local_date: op.day }] : rest };
  }
  if (isLog(op)) return { ...snapshot, logs: { ...snapshot.logs, [op.habitId]: applyLog(snapshot.logs[op.habitId] ?? [], op.entry) } };
  const { logs, quantity, ...rest } = snapshot;
  const at = op.at ?? snapshot.savedAt;
  let state: OptimisticState = { ...rest, todayLogs: { logs, quantity } };
  if (isCheck(op)) state = op.op === "check" ? applyCheckin(state, op.habitId, `optimistic-${op.habitId}`) : removeCheckin(state, op.habitId);
  else if (isItem(op)) state = op.op === "check" ? applyItem(state, op.itemId, at) : removeItem(state, op.itemId);
  else if (isQuantity(op)) {
    state = op.op === "add" ? applyQuantityEntry(state, op.habitId, op.entryId, op.amount, at) : removeQuantityEntry(state, op.entryId);
  } else state = op.itemId ? applyItem(state, op.itemId, at) : applyCheckin(state, op.habitId, `optimistic-photo-${op.habitId}`);
  return {
    ...snapshot,
    itemChecks: state.itemChecks,
    todayCheckins: state.todayCheckins,
    checkins: state.checkins,
    logs: state.todayLogs?.logs ?? logs,
    quantity: state.todayLogs?.quantity ?? quantity,
  };
}

/** Snapshot plus the queued ops, as rows. */
export function overlayToday(
  snapshot: HoySnapshot,
  ops: readonly Op[],
): { rows: TodayRow[]; doneCount: number; total: number; bestDailyStreak: number } {
  const state = ops.reduce(applyOp, snapshot);
  const freezes = snapshot.freezes;
  return buildToday({
    habits: state.habits,
    items: state.items,
    checkins: state.checkins,
    itemChecks: state.itemChecks,
    logs: state.logs,
    quantity: state.quantity,
    frozen: new Map(Object.entries(freezes?.byHabit ?? {})),
    schedules: new Map(Object.entries(freezes?.schedules ?? {})),
    today: snapshot.today,
    timeZone: snapshot.timeZone,
  });
}
