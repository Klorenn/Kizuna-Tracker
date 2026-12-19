import type { SupabaseClient } from "@supabase/supabase-js";
import { buildToday, habitSubtitle } from "@/domain/today";
import { loadTodayCore } from "@/lib/today-core";
import type { Database } from "@/lib/supabase/database.types";
import type { HoyFreezesDto, HoyRowDto, HoySnapshotDto } from "@/lib/hoy-mobile-types";

type Client = SupabaseClient<Database>;

function rowsFrom(data: Extract<Awaited<ReturnType<typeof loadTodayCore>>, { ok: true }>): HoyRowDto[] {
  const built = buildToday({
    habits: data.habits,
    items: data.items,
    checkins: data.checkins,
    itemChecks: data.itemChecks,
    logs: data.todayLogs.logs,
    quantity: data.todayLogs.quantity,
    frozen: data.freezes ? data.freezes.byHabit : undefined,
    schedules: data.freezes ? data.freezes.schedules : undefined,
    today: data.today,
    timeZone: data.timeZone,
  });
  return built.rows.map((row) => ({
    id: row.id,
    name: row.name,
    subtitle: habitSubtitle(row),
    done: row.done,
    requiresPhoto: row.requiresPhoto,
    logType: row.logType,
    items: row.items.map((item) => ({
      id: item.id,
      label: item.label,
      requiresPhoto: item.requiresPhoto,
      checked: item.checked,
    })),
    quantity: row.quantity
      ? {
          total: row.quantity.total,
          step: row.quantity.config.step,
          unit: row.quantity.config.unit,
          label: row.quantity.config.label,
          target: row.quantity.config.target,
          entries: row.quantity.entries,
        }
      : null,
  }));
}

/** One online read of Hoy for the native app. Failed read → null (keep previous snapshot on the phone). */
export async function loadHoySnapshot(client: Client, userId: string, now = new Date()): Promise<HoySnapshotDto | null> {
  const profileRead = Promise.resolve(
    client.from("profiles").select("timezone").eq("id", userId).maybeSingle(),
  ).then(({ data }) => (data?.timezone ? { timezone: data.timezone } : null));
  const data = await loadTodayCore(client, userId, profileRead, now, async () => new Map());
  if (!data.ok) return null;
  const freezes: HoyFreezesDto | null = data.freezes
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
    logs: data.todayLogs.logs as Record<string, unknown>,
    quantity: data.todayLogs.quantity,
    freezes,
    rows: rowsFrom(data),
  };
}
