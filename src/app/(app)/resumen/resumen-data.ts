import { monthOf } from "@/domain/calendar";
import { addDays } from "@/domain/dates";
import { toHabitColor } from "@/domain/habit-colors";
import { LOG_TYPES, type LogType } from "@/domain/logs";
import type { LocalDate } from "@/domain/types";
import { buildLogCards, type LogCard } from "@/lib/log-cards";
import {
  loadCardioData,
  loadQuantityForHabits,
  loadReadingData,
  loadTimeData,
  loadVisitDates,
  loadWatchData,
  loadWeightsAndLatest,
  loadWorkoutData,
  logWindowStart,
  quantityConfigOf,
  type QuantityColumns,
} from "@/lib/logs-data";
import { fetchAll } from "@/lib/paginate";
import { readRows } from "@/lib/read";
import type { createServerClient } from "@/lib/supabase/server";

// What Resumen reads, without the page parts: shared with the Android app.

type Supabase = Awaited<ReturnType<typeof createServerClient>>;

/** "día(s)" or "semana(s)" after a streak. */
export const unitLabel = (n: number, unit: "days" | "weeks") =>
  unit === "days" ? (n === 1 ? "día" : "días") : n === 1 ? "semana" : "semanas";

/** Free keeps one year of detail; Plus extends the history to three years. */
const FREE_HISTORY_DAYS = 366;
const PLUS_HISTORY_DAYS = 1096;

/** The active habits, in Hoy's order. */
export async function loadResumenHabits(supabase: Supabase, userId: string) {
  const res = await supabase
    .from("habits")
    .select(
      "id,name,icon,color,frequency_type,target_per_week,weekdays,created_at,log_type,requires_photo,quantity_unit,quantity_label,quantity_target,quantity_step,quantity_display,glass_ml",
    )
    .eq("user_id", userId)
    .is("archived_at", null)
    .order("position").order("created_at")
    .order("id");
  return readRows(res).map((x) => ({
    ...x,
    color: toHabitColor(x.color),
    logType: ((LOG_TYPES as readonly string[]).includes(x.log_type) ? x.log_type : "none") as LogType,
  }));
}

/** The counted check-ins of these habits since the plan's history began: dates by habit id, oldest first (ONE query). */
export async function loadHistory(
  supabase: Supabase,
  habitIds: string[],
  today: LocalDate,
  hasPlus: boolean,
): Promise<Record<string, LocalDate[]>> {
  const rows = await fetchAll<{ habit_id: string; local_date: LocalDate }>((a, b) =>
    supabase
      .from("checkins")
      .select("habit_id,local_date")
      .in("habit_id", habitIds)
      .is("rejected_at", null)
      .gte("local_date", addDays(today, -(hasPlus ? PLUS_HISTORY_DAYS : FREE_HISTORY_DAYS)))
      .order("local_date")
      .order("id")
      .range(a, b),
  );
  const out: Record<string, LocalDate[]> = {};
  for (const r of rows) (out[r.habit_id] ??= []).push(r.local_date);
  return out;
}

type HabitForCards = { id: string; name: string; logType: LogType } & QuantityColumns;

/**
 * REGISTROS of this month (reading, gym, time, series, quantity, distance and the private
 * weight; each card opens its detail). Reads only what exists, all at once: the data of a
 * kind only when there is a habit of that kind, ONE query for every quantity habit (grouped
 * here), weights always (they do not depend on habits; own Resumen only).
 */
export async function loadLogCards(
  supabase: Supabase,
  userId: string,
  today: LocalDate,
  habits: HabitForCards[],
): Promise<LogCard[]> {
  const windowStart = logWindowStart(today);
  const has = (t: LogType) => habits.some((h) => h.logType === t);
  const hasReading = has("reading");
  const hasWorkout = has("workout");
  // the first three quantity habits (creation order) get a card
  const quantityHabits = habits
    .filter((h) => h.logType === "quantity")
    .flatMap((h) => {
      const config = quantityConfigOf(h);
      return config ? [{ habitId: h.id, name: h.name, config }] : [];
    })
    .slice(0, 3);
  const [readingData, workoutData, visits, weights, time, watch, quantityData, cardio] = await Promise.all([
    hasReading ? loadReadingData(supabase, userId, windowStart) : null,
    hasWorkout ? loadWorkoutData(supabase, userId, windowStart) : null,
    hasWorkout ? loadVisitDates(supabase, userId, windowStart) : null,
    loadWeightsAndLatest(supabase, userId, windowStart),
    has("time") ? loadTimeData(supabase, userId, windowStart) : null,
    has("watch") ? loadWatchData(supabase, userId, windowStart) : null,
    quantityHabits.length > 0
      ? loadQuantityForHabits(supabase, userId, quantityHabits.map((h) => h.habitId), windowStart)
      : null,
    has("cardio") ? loadCardioData(supabase, userId, windowStart) : null,
  ]);
  // the newest weigh-in may be older than the window: still shown, with its date
  const { entries: weightEntries, latest: latestWeight } = weights;
  const month = monthOf(today);
  return buildLogCards({
    month,
    reading: readingData,
    workout: workoutData,
    visits,
    weights: weightEntries,
    latestWeight,
    time,
    watch,
    quantity: quantityData
      ? quantityHabits.map((h) => ({
          ...h,
          entries: quantityData.get(h.habitId)?.entries ?? [],
          doneDates: quantityData.get(h.habitId)?.doneDates ?? [],
        }))
      : null,
    cardio,
  });
}
