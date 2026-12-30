import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import { addQuantityRpc, removeQuantityRpc } from "@/lib/tracking-rpc";
import { undoCheckinCore } from "@/lib/undo-checkin";

/**
 * The calls Hoy actually makes. A throw leaves this function: `checkInRpc` / `checkItemRpc` /
 * `undoCheckInRpc` swallow it, so they are not used. Quantity goes through its own wrappers,
 * which report `retry` instead of throwing.
 */

export type Client = SupabaseClient<Database>;
export type RpcReply = { ok: true } | { ok: false; error: string; retry?: boolean; /** it can never be saved: `error` is already written for the person */ final?: boolean };

export async function sendTodayCheck(client: Client, habitId: string): Promise<RpcReply> {
  const { data, error } = await client.rpc("create_checkin", { p_habit_id: habitId });
  if (error) return { ok: false, error: error.message };
  if (!data?.[0]) return { ok: false, error: "empty" };
  return { ok: true };
}

export async function sendCheckOn(client: Client, habitId: string, date: string): Promise<RpcReply> {
  const { data, error } = await client.rpc("create_checkin_on", { p_habit_id: habitId, p_date: date });
  if (error) return { ok: false, error: error.message };
  if (!data?.[0]) return { ok: false, error: "empty" };
  return { ok: true };
}

export async function sendItemCheck(client: Client, itemId: string): Promise<RpcReply> {
  const { data, error } = await client.rpc("check_item", { p_item_id: itemId });
  if (error) return { ok: false, error: error.message };
  if (!data?.[0]) return { ok: false, error: "empty" };
  return { ok: true };
}

export async function sendItemUncheck(client: Client, itemId: string): Promise<RpcReply> {
  const { error } = await client.rpc("uncheck_item", { p_item_id: itemId });
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

export async function sendUndo(client: Client, userId: string, habitId: string, now: Date, when: "today" | "yesterday"): Promise<RpcReply> {
  const result = await undoCheckinCore(client, userId, habitId, now, when);
  return result.ok ? { ok: true } : { ok: false, error: result.error };
}

export async function sendQuantityAdd(client: Client, habitId: string, entryId: string, amount: number): Promise<RpcReply> {
  const result = await addQuantityRpc(client, habitId, entryId, amount);
  return result.ok ? { ok: true } : { ok: false, error: result.error, retry: result.retry };
}

export async function sendQuantityRemove(client: Client, entryId: string): Promise<RpcReply> {
  const result = await removeQuantityRpc(client, entryId);
  if (result.ok) return { ok: true };
  return { ok: false, error: result.error };
}
