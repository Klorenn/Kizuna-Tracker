import type { SupabaseClient } from "@supabase/supabase-js";
import { checkinDateAllowed } from "@/domain/checkin-window";
import { addDays, localDate } from "@/domain/dates";
import { QUANTITY_ERRORS, QUANTITY_MESSAGES } from "@/lib/quantity-copy";
import { isStaleTap } from "@/lib/stale-day";
import type { Database } from "@/lib/supabase/database.types";
import { CANNOT_UNDO, ERRORS, NO_CHECKIN_TODAY } from "@/lib/tracking-copy";
import { addQuantityRpc, removeQuantityRpc } from "@/lib/tracking-rpc";
import { undoCheckinCore } from "@/lib/undo-checkin";
import type { HoyOp } from "@/lib/hoy-mobile-types";

type Client = SupabaseClient<Database>;
type Reply = { ok: true } | { ok: false; error: string; retry?: boolean };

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
  ...Object.values(QUANTITY_ERRORS).filter((message) => message !== QUANTITY_ERRORS.not_authenticated),
]);
const NETWORK = /fetch|network|failed to fetch|econn|timeout|load failed/i;

function isAuth(error: string): boolean {
  return error.includes("not_authenticated") || error === ERRORS.not_authenticated;
}

function isFinal(error: string): boolean {
  return FINAL_CODES.some((code) => error.includes(code)) || FINAL_TEXT.has(error);
}

function settle(reply: Reply): "drop" | "stop" {
  if (reply.ok) return "drop";
  if (reply.retry || isAuth(reply.error)) return "stop";
  if (reply.error === QUANTITY_MESSAGES.offlineAdd || reply.error === QUANTITY_MESSAGES.offlineRemove || NETWORK.test(reply.error)) {
    return "stop";
  }
  if (isFinal(reply.error)) return "drop";
  return "stop";
}

function discard(op: HoyOp, now: Date): boolean {
  let today: string;
  try {
    today = localDate(now, op.zone);
  } catch {
    return false;
  }
  if (op.kind === "item") return op.day !== today;
  if (op.kind === "quantity") return isStaleTap(op, now.getTime());
  if (op.op === "undo") return op.day !== today && op.day !== addDays(today, -1);
  return op.day !== today && !checkinDateAllowed(now, op.zone, op.day);
}

async function replyFor(client: Client, userId: string, op: HoyOp, now: Date): Promise<Reply> {
  const today = localDate(now, op.zone);
  if (op.kind === "item") {
    if (op.op === "check") {
      const { data, error } = await client.rpc("check_item", { p_item_id: op.itemId });
      if (error) return { ok: false, error: error.message };
      if (!data?.[0]) return { ok: false, error: "empty" };
      return { ok: true };
    }
    const { error } = await client.rpc("uncheck_item", { p_item_id: op.itemId });
    return error ? { ok: false, error: error.message } : { ok: true };
  }
  if (op.kind === "check") {
    if (op.op === "undo") {
      const result = await undoCheckinCore(client, userId, op.habitId, now, op.day === today ? "today" : "yesterday");
      return result.ok ? { ok: true } : { ok: false, error: result.error };
    }
    if (op.day === today) {
      const { data, error } = await client.rpc("create_checkin", { p_habit_id: op.habitId });
      if (error) return { ok: false, error: error.message };
      if (!data?.[0]) return { ok: false, error: "empty" };
      return { ok: true };
    }
    const { data, error } = await client.rpc("create_checkin_on", { p_habit_id: op.habitId, p_date: op.day });
    if (error) return { ok: false, error: error.message };
    if (!data?.[0]) return { ok: false, error: "empty" };
    return { ok: true };
  }
  if (op.op === "add") {
    const result = await addQuantityRpc(client, op.habitId, op.entryId, op.amount);
    return result.ok ? { ok: true } : { ok: false, error: result.error, retry: result.retry };
  }
  const result = await removeQuantityRpc(client, op.entryId);
  return result.ok ? { ok: true } : { ok: false, error: result.error };
}

function sameOp(a: HoyOp, b: HoyOp): boolean {
  if (a.kind !== b.kind || a.day !== b.day || a.op !== b.op) return false;
  if (a.kind === "check" && b.kind === "check") return a.habitId === b.habitId;
  if (a.kind === "item" && b.kind === "item") return a.itemId === b.itemId;
  if (a.kind === "quantity" && b.kind === "quantity") return a.entryId === b.entryId;
  return false;
}

export type FlushBodyResult = { finished: boolean; remaining: HoyOp[] };

/**
 * Applies queued ops in item → check → quantity order. Stops on network/auth/retry;
 * drops final refusals. Does not touch phone storage — the client replaces `remaining`.
 */
export async function flushHoyOps(client: Client, userId: string, ops: readonly HoyOp[], now = new Date()): Promise<FlushBodyResult> {
  let remaining = [...ops];
  for (const kind of ["item", "check", "quantity"] as const) {
    for (const op of [...remaining]) {
      if (op.kind !== kind) continue;
      if (discard(op, now)) {
        remaining = remaining.filter((item) => !sameOp(item, op));
        continue;
      }
      let reply: Reply;
      try {
        reply = await replyFor(client, userId, op, now);
      } catch {
        return { finished: false, remaining };
      }
      if (settle(reply) === "stop") return { finished: false, remaining };
      remaining = remaining.filter((item) => !sameOp(item, op));
    }
  }
  return { finished: remaining.length === 0, remaining };
}

export function isHoyOp(value: unknown): value is HoyOp {
  if (!value || typeof value !== "object") return false;
  const op = value as Record<string, unknown>;
  if (typeof op.kind !== "string" || typeof op.day !== "string" || typeof op.zone !== "string" || typeof op.op !== "string") {
    return false;
  }
  if (op.kind === "check") {
    return typeof op.habitId === "string" && (op.op === "check" || op.op === "undo");
  }
  if (op.kind === "item") {
    return typeof op.habitId === "string" && typeof op.itemId === "string" && (op.op === "check" || op.op === "undo");
  }
  if (op.kind === "quantity") {
    return (
      typeof op.habitId === "string" &&
      typeof op.entryId === "string" &&
      typeof op.amount === "number" &&
      (op.op === "add" || op.op === "remove")
    );
  }
  return false;
}
