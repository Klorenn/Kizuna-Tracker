"use server";

import { revalidatePath } from "next/cache";
import { pushUnsent } from "@/lib/notify";
import { parseReaction, type ReactionEmoji } from "@/lib/reactions";
import type { NudgeState } from "@/lib/nudge";
import { requireUser } from "@/lib/require-user";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const GENERIC = "No pudimos guardar tu reacción. Inténtalo de nuevo.";
const GONE = "Este registro ya no está disponible.";

/**
 * Sets the viewer's reaction on a check-in (null removes it). The react_to_checkin RPC checks who may
 * see the check-in and stores the owner's notification at most once per reactor and check-in; this
 * only pushes that row right after the response (pushUnsent is at-most-once, the cron sweeps leftovers).
 */
export async function reactToCheckin(
  checkinId: unknown,
  emoji: unknown,
): Promise<{ ok: true; mine: ReactionEmoji | null } | { ok: false; error: string }> {
  const parsed = emoji === null ? null : parseReaction(emoji);
  if (typeof checkinId !== "string" || !UUID.test(checkinId) || (emoji !== null && !parsed)) {
    return { ok: false, error: GENERIC };
  }
  const auth = await requireUser();
  if (!auth.ok) return { ok: false, error: auth.error };
  const { data, error } = await auth.supabase.rpc("react_to_checkin", { p_checkin: checkinId, p_emoji: parsed as string });
  if (error) return { ok: false, error: error.message?.includes("checkin_not_found") ? GONE : GENERIC };
  // Without this, coming back to Amigos serves the cached page from before the tap and the
  // reaction looks lost (the row is saved; the page snapshot is stale).
  revalidatePath("/amigos");
  if (parsed) {
    const { data: row } = await auth.supabase.from("checkins").select("user_id").eq("id", checkinId).maybeSingle();
    if (row?.user_id && row.user_id !== auth.userId) await pushUnsent(row.user_id, "checkin_reaction", { defer: true });
  }
  return { ok: true, mine: parseReaction(data) };
}


const NUDGE_SENT = "Ya le diste un empujón hoy";
const NUDGE_NOTHING = "Ya no le queda nada pendiente hoy.";
const NUDGE_GENERIC = "No pudimos darle el empujón. Inténtalo de nuevo.";

/**
 * "Darle un empujón": send_nudge checks the friendship, the one-per-day rule (receiver's local day) and
 * picks a pending habit the viewer can see; this pushes the friend's notification right after the
 * response. A refusal carries the state the button should switch to.
 */
export async function nudgeFriend(
  friendId: unknown,
): Promise<{ ok: true } | { ok: false; error: string; state?: NudgeState }> {
  if (typeof friendId !== "string" || !UUID.test(friendId)) return { ok: false, error: NUDGE_GENERIC };
  const auth = await requireUser();
  if (!auth.ok) return { ok: false, error: auth.error };
  const { error } = await auth.supabase.rpc("send_nudge", { p_receiver: friendId });
  if (error) {
    if (error.message?.includes("already_nudged")) return { ok: false, error: NUDGE_SENT, state: "sent" };
    if (error.message?.includes("nothing_pending")) return { ok: false, error: NUDGE_NOTHING, state: "none" };
    return { ok: false, error: NUDGE_GENERIC };
  }
  await pushUnsent(friendId, "nudge", { defer: true });
  return { ok: true };
}
