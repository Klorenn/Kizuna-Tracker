import { monthTitle, parseMonthParam, shiftMonth, withSearch, type MonthKey } from "@/domain/calendar";
import { DEFAULT_HABIT_COLOR, toHabitColor, type HabitColor } from "@/domain/habit-colors";
import { formatAmount, type QuantityConfig } from "@/domain/quantity";
import type { LocalDate } from "@/domain/types";
import type { QuantityColumns } from "@/lib/logs-data";
import { readRows } from "@/lib/read";
import type { createServerClient } from "@/lib/supabase/server";

// What the REGISTROS detail views compute and read, without the page parts: shared with the Android app.

type Supabase = Awaited<ReturnType<typeof createServerClient>>;
type PaintHabit = { id: string; color: HabitColor } | null;

export type LogHabitRow = { id: string; name: string; color: string; log_type: string; archived_at: string | null } & QuantityColumns;

export type LogsBase = {
  today: LocalDate;
  current: MonthKey;
  readingHabit: PaintHabit;
  workoutHabit: PaintHabit;
  timeHabit: PaintHabit;
  watchHabit: PaintHabit;
  cardioHabit: PaintHabit;
  /** Every habit with a log (archived too: their sums stay in Resumen), with the quantity goal columns. */
  logHabits: LogHabitRow[];
};

/** The habits with a log. A failed read throws: an empty list would hide the log sections and 404 a real habit. */
export async function loadLogHabits(supabase: Supabase, userId: string): Promise<LogHabitRow[]> {
  const res = await supabase
    .from("habits")
    .select(
      "id,name,color,log_type,archived_at,quantity_unit,quantity_label,quantity_target,quantity_step,quantity_display,glass_ml",
    )
    .eq("user_id", userId)
    .neq("log_type", "none")
    .order("position").order("created_at")
    .order("id");
  if (res.error) throw new Error(`habits read failed: ${res.error.message}`);
  return readRows(res);
}

/** The local today and the habits whose colors paint the charts (first active of each type). */
export function logsBase(logHabits: LogHabitRow[], today: LocalDate): LogsBase {
  const first = (type: string): PaintHabit => {
    const h = logHabits.find((x) => x.log_type === type && x.archived_at === null);
    return h ? { id: h.id, color: toHabitColor(h.color) } : null;
  };
  return {
    today,
    current: today.slice(0, 7),
    readingHabit: first("reading"),
    workoutHabit: first("workout"),
    timeHabit: first("time"),
    watchHabit: first("watch"),
    cardioHabit: first("cardio"),
    logHabits,
  };
}

/** How far back the month stepper goes: twelve months before the current one. */
export const STEPPER_MONTHS = 12;

export const colorOf = (h: { color: HabitColor } | null): HabitColor => h?.color ?? DEFAULT_HABIT_COLOR;

/** `?rango=12` → 12 months of comparison; anything else → 6. */
export const parseRange = (raw: string | string[] | undefined): 6 | 12 =>
  (Array.isArray(raw) ? raw[0] : raw) === "12" ? 12 : 6;

/** `?mes=` within the stepper's reach (twelve months back, never after the current month). */
export const resolveMonth = (raw: string | string[] | undefined, current: MonthKey): MonthKey =>
  parseMonthParam(raw, { current, earliest: shiftMonth(current, -STEPPER_MONTHS) });

/** First day the data must reach for `range` months ending at `month`, plus the month before them. */
export const dataFrom = (month: MonthKey, range: number): LocalDate => `${shiftMonth(month, -range)}-01`;

/** Stepper links for a detail view, keeping the range. */
export function stepper(path: string, month: MonthKey, current: MonthKey, range: 6 | 12) {
  const href = (m: MonthKey) =>
    withSearch(path, { mes: m === current ? undefined : m, rango: range === 12 ? "12" : undefined });
  return {
    prevHref: month > shiftMonth(current, -STEPPER_MONTHS) ? href(shiftMonth(month, -1)) : null,
    nextHref: month < current ? href(shiftMonth(month, 1)) : null,
  };
}

/** "Octubre". */
export const monthName = (m: MonthKey) => monthTitle(m).name;

/** 3.835 → "3,8k"; 26 → "26": short enough for a bar label. */
export function compactNumber(n: number): string {
  const abs = Math.abs(n);
  const sign = n < 0 ? "-" : "";
  if (abs >= 10000) return `${sign}${Math.round(abs / 1000)}k`;
  if (abs >= 1000) return `${sign}${(Math.round(abs / 100) / 10).toString().replace(".", ",")}k`;
  return `${sign}${Math.round(abs * 10) / 10}`.replace(".", ",");
}

/** Bar labels in hours with one decimal: 310 min → "5,2 h". */
export const hours = (min: number) => `${compactNumber(Math.round(min / 6) / 10)} h`;

const UNIT_NAME = { ml: "ml", steps: "pasos", km: "km", times: "veces", minutes: "min" } as const;

/** A quantity goal in the unit people read: glasses, or the base unit in a compact form. */
export function quantityText(config: QuantityConfig) {
  const glasses = config.display === "glasses";
  return {
    short: (n: number) => (glasses ? compactNumber(Math.round((n / config.glassMl) * 10) / 10) : compactNumber(n)),
    unitName: glasses ? "vasos" : config.unit === "custom" ? (config.label ?? "") : UNIT_NAME[config.unit],
    perDay: (m: { days: number; average: number }) => (m.days === 0 ? "—" : formatAmount(m.average, config)),
  };
}
