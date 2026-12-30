import { checkinDateAllowed } from "@/domain/checkin-window";
import { addDays, localDate } from "@/domain/dates";
import { PHOTO_NOT_JPEG, PHOTO_SAVE_ERROR, PHOTO_TOO_BIG } from "@/lib/photo-copy";
import { QUANTITY_ERRORS, QUANTITY_MESSAGES } from "@/lib/quantity-copy";
import { isStaleTap } from "@/lib/stale-day";
import { CANNOT_UNDO, ERRORS, NO_CHECKIN_TODAY } from "@/lib/tracking-copy";
import { supabase } from "../lib/supabase";
import { settleOutcome } from "../offline/outcomes";
import { keepRefusedWorkout } from "../workout/draft";
import { forgetPhoto, sendPhoto } from "./photo";
import { applyOp } from "./outbox";
import { currentSnapshot } from "./rollover";
import { addRefusal, hoyGeneration, readOutbox, readRefusals, writeOutbox, writeSnapshot } from "./store";
import { NO_DAY, sendLog } from "./send-log";
import { sendCheckOn, sendItemCheck, sendItemUncheck, sendQuantityAdd, sendQuantityRemove, sendTodayCheck, sendUndo, type Client, type RpcReply } from "./send";
import type { LogEntry, Op, PhotoOp } from "./types";

/**
 * One flight per account: a second `flush` waits on the same promise. Ops go in the order they were made.
 * An op is marked `tried` on disk before it leaves, and a saved one is written into the snapshot as it leaves the queue,
 * so Hoy never flips back between the answer and the next read. A refusal or an expired day leaves a notice.
 * The last checked step creates the day's check-in on the server (`check_item` → `complete_day_from_items`).
 * A throw, a dropped network or `retry` keeps that op and sends nothing after it. The entryId stays.
 * A final refusal is dropped and the flush continues. `not_authenticated` keeps the op and stops. No sign-out.
 */

/** Every refusal the database can give. Only a missing session is worth waiting for: the rest would block the queue forever. */
const FINAL_CODES = Object.keys(ERRORS).filter((code) => code !== "not_authenticated");
const FINAL_TEXT = new Set<string>([
  ...FINAL_CODES.map((code) => ERRORS[code]),
  CANNOT_UNDO,
  NO_CHECKIN_TODAY,
  "Ayer no hay un registro que deshacer.",
  PHOTO_NOT_JPEG,
  PHOTO_SAVE_ERROR,
  PHOTO_TOO_BIG,
  "No encontramos ese hábito.",
  "No encontramos ese paso.",
  "No tienes acceso.",
  "Este hábito no pide foto.",
  "Un hábito de cantidad no lleva foto: suma la cantidad desde Hoy.",
  "Este hábito pide la foto en el hábito, no en sus pasos.",
  "La solicitud no es válida.",
  "Falta la foto.",
  "Falta el hábito o el paso.",
  "Solicitud no válida.",
  ...Object.values(QUANTITY_ERRORS).filter((message) => message !== QUANTITY_ERRORS.not_authenticated),
]);
const NETWORK = /fetch|network|failed to fetch|econn|timeout|load failed/i;

export type FlushResult = { finished: boolean };
export type FlushDeps = { now?: Date; client?: Client; sendPhoto?: (op: PhotoOp) => Promise<RpcReply> };

let flight: { userId: string; promise: Promise<FlushResult> } | null = null;

/** Undoing what is already undone is what the person wanted: no notice. */
const ALREADY_UNDONE = new Set<string>([NO_CHECKIN_TODAY, "Ayer no hay un registro que deshacer."]);
export const DAY_OVER = "El día terminó antes de poder enviarlo.";

function isAuth(error: string): boolean {
  return error.includes("not_authenticated") || error === ERRORS.not_authenticated;
}

function isFinal(error: string): boolean {
  return FINAL_CODES.some((code) => error.includes(code)) || FINAL_TEXT.has(error);
}

function settle(reply: RpcReply): "drop" | "stop" {
  if (reply.ok) return "drop";
  if (reply.final) return "drop";
  if (reply.retry || isAuth(reply.error)) return "stop";
  if (reply.error === QUANTITY_MESSAGES.offlineAdd || reply.error === QUANTITY_MESSAGES.offlineRemove || NETWORK.test(reply.error)) return "stop";
  if (isFinal(reply.error)) return "drop";
  return "stop";
}

/** `true` when the op can no longer be saved and should leave the queue without a call. */
function discard(op: Op, now: Date): boolean {
  // a log can be saved on any day that has its check-in: the server is asked
  if (op.kind === "log") return false;
  let today: string;
  try {
    today = localDate(now, op.zone);
  } catch {
    return false;
  }
  if (op.kind === "item" || op.kind === "photo") return op.day !== today;
  if (op.kind === "quantity") return isStaleTap(op, now.getTime());
  if (op.op === "undo") return op.day !== today && op.day !== addDays(today, -1);
  return op.day !== today && !checkinDateAllowed(now, op.zone, op.day);
}

async function replyFor(client: Client, userId: string, op: Op, now: Date, upload: (op: PhotoOp) => Promise<RpcReply>): Promise<RpcReply> {
  if (op.kind === "log") return sendLog(client, userId, op, (entry) => patchLog(userId, op.id, entry));
  const today = localDate(now, op.zone);
  if (op.kind === "photo") return upload(op);
  if (op.kind === "item") return op.op === "check" ? sendItemCheck(client, op.itemId) : sendItemUncheck(client, op.itemId);
  if (op.kind === "check") {
    if (op.op === "undo") return sendUndo(client, userId, op.habitId, now, op.day === today ? "today" : "yesterday");
    if (op.day === today) return sendTodayCheck(client, op.habitId);
    return sendCheckOn(client, op.habitId, op.day);
  }
  if (op.op === "add") return sendQuantityAdd(client, op.habitId, op.entryId, op.amount);
  return sendQuantityRemove(client, op.entryId);
}

function sameOp(a: Op, b: Op): boolean {
  if (a.kind !== b.kind || a.day !== b.day || a.op !== b.op) return false;
  if (a.kind === "log" && b.kind === "log") return a.id === b.id;
  if (a.kind === "check" && b.kind === "check") return a.habitId === b.habitId;
  if (a.kind === "item" && b.kind === "item") return a.itemId === b.itemId;
  if (a.kind === "quantity" && b.kind === "quantity") return a.entryId === b.entryId;
  if (a.kind === "photo" && b.kind === "photo") return a.habitId === b.habitId && (a.itemId ?? "") === (b.itemId ?? "") && a.uri === b.uri;
  return false;
}

/** Marks the op as sent on disk. False when it is no longer queued (the person undid it before its turn). */
function markTried(userId: string, op: Op): boolean {
  const ops = readOutbox(userId)?.ops ?? [];
  const at = ops.findIndex((item) => sameOp(item, op));
  if (at === -1) return false;
  if (!ops[at].tried) writeOutbox({ userId, ops: ops.map((item, i) => (i === at ? { ...item, tried: true as const } : item)) });
  return true;
}

/** What a sum must remember before it leaves, so a retry never counts it twice. */
function patchLog(userId: string, id: string, entry: LogEntry) {
  const ops = readOutbox(userId)?.ops ?? [];
  writeOutbox({ userId, ops: ops.map((op) => (op.kind === "log" && op.id === id ? { ...op, entry } : op)) });
}

function removeOp(userId: string, op: Op) {
  const ops = readOutbox(userId)?.ops ?? [];
  const at = ops.findIndex((item) => sameOp(item, op));
  if (at !== -1) writeOutbox({ userId, ops: ops.filter((_, i) => i !== at) });
  if (op.kind === "photo") void forgetPhoto(op.uri);
}

function saved(userId: string, op: Op, now: Date) {
  const snapshot = currentSnapshot(userId, now);
  if (snapshot) writeSnapshot(applyOp(snapshot, op));
  removeOp(userId, op);
  if (op.kind === "log") settleOutcome(op.id, null);
}

/** A log without its check-in: when the check was refused, that notice already says why. */
function refusedLog(userId: string, op: Extract<Op, { kind: "log" }>, reason: string, name: string, now: Date) {
  const check = reason === NO_DAY ? readRefusals(userId).find((r) => r.habitId === op.habitId && (r.id === `${op.habitId}:check:${op.day}` || r.id === `${op.habitId}:photo:${op.day}`)) : undefined;
  removeOp(userId, op);
  // the open form shows it; with nobody looking it waits on Hoy, and a workout goes back to its screen
  if (settleOutcome(op.id, check?.reason ?? reason)) return;
  if (op.entry.type === "workout") keepRefusedWorkout(userId, op.habitId, op.day, op.entry);
  if (!check) addRefusal(userId, { id: `${op.habitId}:${op.id}:${op.day}`, habitId: op.habitId, name, reason, at: now.toISOString() });
}

function refused(userId: string, op: Op, reason: string, now: Date) {
  const name = currentSnapshot(userId, now)?.habits.find((habit) => habit.id === op.habitId)?.name ?? "Un hábito";
  if (op.kind === "log") return refusedLog(userId, op, reason, name, now);
  const target = op.kind === "item" ? op.itemId : op.kind === "quantity" ? op.entryId : op.kind;
  addRefusal(userId, { id: `${op.habitId}:${target}:${op.day}`, habitId: op.habitId, name, reason, at: now.toISOString() });
  removeOp(userId, op);
}

/** Refusals written for a person pass through; a raw server code becomes its Spanish copy. */
function reasonOf(error: string): string {
  const code = FINAL_CODES.find((c) => error.includes(c));
  return code ? ERRORS[code] : error;
}

async function run(userId: string, client: Client, now: Date, upload: (op: PhotoOp) => Promise<RpcReply>): Promise<FlushResult> {
  const gen = hoyGeneration();
  for (const op of readOutbox(userId)?.ops ?? []) {
    if (hoyGeneration() !== gen) return { finished: false };
    if (discard(op, now)) {
      refused(userId, op, DAY_OVER, now);
      continue;
    }
    if (!markTried(userId, op)) continue;
    let reply: RpcReply;
    try {
      reply = await replyFor(client, userId, op, now, upload);
    } catch {
      return { finished: false };
    }
    if (settle(reply) === "stop") return { finished: false };
    if (hoyGeneration() !== gen) return { finished: false };
    if (reply.ok) saved(userId, op, now);
    else if (op.op === "undo" && ALREADY_UNDONE.has(reply.error)) removeOp(userId, op);
    else refused(userId, op, reasonOf(reply.error), now);
  }
  if (hoyGeneration() !== gen) return { finished: false };
  return { finished: (readOutbox(userId)?.ops.length ?? 0) === 0 };
}

export function flush(userId: string, deps: FlushDeps = {}): Promise<FlushResult> {
  if (flight?.userId === userId) return flight.promise;
  const now = deps.now ?? new Date();
  const promise = run(userId, deps.client ?? supabase(), now, deps.sendPhoto ?? sendPhoto).finally(() => {
    if (flight?.promise === promise) flight = null;
  });
  flight = { userId, promise };
  return promise;
}
