import { loadTodayCore } from "@/lib/today-core";
import { supabase } from "../lib/supabase";
import type { HoyFreezes, HoySnapshot } from "./types";

/**
 * One online read of Hoy. The profile timezone is the only profile column we need.
 * Group chips are not part of the native snapshot. A failed read is null: the previous snapshot stays.
 */
export async function loadHoy(userId: string, now = new Date()): Promise<HoySnapshot | null> {
  const client = supabase();
  const profileRead = Promise.resolve(
    client.from("profiles").select("timezone").eq("id", userId).maybeSingle(),
  ).then(({ data }) => (data?.timezone ? { timezone: data.timezone } : null));
  const data = await loadTodayCore(client, userId, profileRead, now, async () => new Map());
  if (!data.ok) return null;
  const freezes: HoyFreezes | null = data.freezes
    ? {
        allowance: data.freezes.allowance,
        used: data.freezes.used,
        left: data.freezes.left,
        byHabit: Object.fromEntries(data.freezes.byHabit),
        schedules: Object.fromEntries(data.freezes.schedules),
      }
    : null;
  return {
    userId,
    savedAt: now.toISOString(),
    today: data.today,
    timeZone: data.timeZone,
    habits: data.habits,
    items: data.items,
    itemChecks: data.itemChecks,
    todayCheckins: data.todayCheckins,
    checkins: data.checkins,
    logs: data.todayLogs.logs,
    quantity: data.todayLogs.quantity,
    freezes,
  };
}
