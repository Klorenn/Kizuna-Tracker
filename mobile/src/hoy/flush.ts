import { checkinDateAllowed } from "@/domain/checkin-window";
import { addDays, localDate } from "@/domain/dates";
import { PHOTO_NOT_JPEG, PHOTO_SAVE_ERROR, PHOTO_TOO_BIG } from "@/lib/photo-copy";
import { QUANTITY_ERRORS, QUANTITY_MESSAGES } from "@/lib/quantity-copy";
import { isStaleTap } from "@/lib/stale-day";
import { CANNOT_UNDO, ERRORS, NO_CHECKIN_TODAY } from "@/lib/tracking-copy";
import { supabase } from "../lib/supabase";
import { forgetPhoto, sendPhoto } from "./photo";
import { hoyGeneration, readOutbox, writeOutbox } from "./store";
import { sendCheckOn, sendItemCheck, sendItemUncheck, sendQuantityAdd, sendQuantityRemove, sendTodayCheck, sendUndo, type Client, type RpcReply } from "./send";
import type { Op, PhotoOp } from "./types";

/**
 * One flight: a second `flush` waits on the same promise. Photos, then items, then checks, then quantities.
 * The last checked step creates the day's check-in on the server (`check_item` → `complete_day_from_items`).
 * A throw, a dropped network or `retry` keeps that op and sends nothing after it. The entryId stays.
 * A final refusal is dropped and the flush continues. `not_authenticated` keeps the op and stops. No sign-out.
 */

const FINAL_CODES = ["photo_required", "habit_has_items", "quantity_habit", "habit_not_found", "item_not_found", "date_locked"];
const FINAL_TEXT = new Set<string>([
  ERRORS.photo_required,
  ERRORS.habit_has_items,
  ERRORS.quantity_habit,
  ERRORS.habit_not_found,
  ERRORS.item_not_found,
  ERRORS.date_locked,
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

let flight: Promise<FlushResult> | null = null;

function isAuth(error: string): boolean {
  return error.includes("not_authenticated") || error === ERRORS.not_authenticated;
}

function isFinal(error: string): boolean {
  return FINAL_CODES.some((code) => error.includes(code)) || FINAL_TEXT.has(error);
}

function settle(reply: RpcReply): "drop" | "stop" {
  if (reply.ok) return "drop";
  if (reply.retry || isAuth(reply.error)) return "stop";
  if (reply.error === QUANTITY_MESSAGES.offlineAdd || reply.error === QUANTITY_MESSAGES.offlineRemove || NETWORK.test(reply.error)) return "stop";
  if (isFinal(reply.error)) return "drop";
  return "stop";
}

/** `true` when the op can no longer be saved and should leave the queue without a call. */
function discard(op: Op, now: Date): boolean {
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
  if (a.kind === "check" && b.kind === "check") return a.habitId === b.habitId;
  if (a.kind === "item" && b.kind === "item") return a.itemId === b.itemId;
  if (a.kind === "quantity" && b.kind === "quantity") return a.entryId === b.entryId;
  if (a.kind === "photo" && b.kind === "photo") return a.habitId === b.habitId && (a.itemId ?? "") === (b.itemId ?? "");
  return false;
}

function dropOp(userId: string, op: Op, gen: number) {
  if (hoyGeneration() !== gen) return;
  const current = readOutbox(userId);
  if (!current) return;
  writeOutbox({ userId, ops: current.ops.filter((item) => !sameOp(item, op)) });
  if (op.kind === "photo") void forgetPhoto(op.uri);
}

async function run(userId: string, client: Client, now: Date, upload: (op: PhotoOp) => Promise<RpcReply>): Promise<FlushResult> {
  const gen = hoyGeneration();
  const initial = readOutbox(userId)?.ops ?? [];
  for (const kind of ["photo", "item", "check", "quantity"] as const) {
    for (const op of initial) {
      if (op.kind !== kind) continue;
      if (hoyGeneration() !== gen) return { finished: false };
      if (discard(op, now)) {
        dropOp(userId, op, gen);
        continue;
      }
      let reply: RpcReply;
      try {
        reply = await replyFor(client, userId, op, now, upload);
      } catch {
        return { finished: false };
      }
      if (settle(reply) === "stop") return { finished: false };
      dropOp(userId, op, gen);
    }
  }
  if (hoyGeneration() !== gen) return { finished: false };
  return { finished: (readOutbox(userId)?.ops.length ?? 0) === 0 };
}

export function flush(userId: string, deps: FlushDeps = {}): Promise<FlushResult> {
  if (flight) return flight;
  const now = deps.now ?? new Date();
  const client = deps.client ?? supabase();
  const upload = deps.sendPhoto ?? sendPhoto;
  flight = run(userId, client, now, upload).finally(() => {
    flight = null;
  });
  return flight;
}
