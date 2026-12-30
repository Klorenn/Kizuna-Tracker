import { QUANTITY_LOCKED } from "@/components/habit-form-logic";
import { currentBook, currentSeries } from "@/components/logs/progress-view";
import { earliestMonth, monthOf, recentMonths, type MonthKey } from "@/domain/calendar";
import { addDays, localDate, safeTimeZone } from "@/domain/dates";
import { toHabitColor } from "@/domain/habit-colors";
import { LOG_TYPES, type LogType } from "@/domain/logs";
import type { HabitDraft, IconKey, PresetKey, Visibility } from "@/domain/presets";
import { habitStreaks } from "@/domain/streaks";
import type { LocalDate } from "@/domain/types";
import { frequencyFromRow } from "@/domain/weekdays";
import { loadFirstCheckinDate, loadMonthDays } from "@/lib/calendar-data";
import { monthOverview, type HabitDay, type MonthOverview } from "@/lib/calendar-days";
import { loadGoalsResult } from "@/lib/goals-data";
import { habitInOpenChallenge } from "@/lib/habit-challenge-lock";
import { loadCardioData, loadQuantityData, loadReadingData, loadSeenEpisodes, loadTimeData, loadVisitDates, loadWatchData, loadWorkoutData, logWindowStart, quantityConfigOf, unloggedWorkoutDate, type QuantityColumns } from "@/lib/logs-data";
import { loadMyMonth, type Rpc } from "@/lib/outings-data";
import { read, readRows } from "@/lib/read";
import { streakWindow, weeklyCounts } from "@/lib/stats";
import { claimFreezes } from "@/lib/today-core";
import { countLogged } from "@/lib/today-entry";
import type { Client } from "../data/use-saved";
import { loadMe } from "../data/viewer";

const OVERVIEW_MONTHS = 12;
const HISTORY_DAYS = 366;

const readHabit = async (client: Client, userId: string, id: string) =>
  read(
    await client
      .from("habits")
      .select("id,name,icon,color,visibility,requires_photo,frequency_type,target_per_week,weekdays,created_at,log_type,quantity_unit,quantity_label,quantity_target,quantity_step,quantity_display,glass_ml")
      .eq("id", id)
      .eq("user_id", userId)
      .is("archived_at", null)
      .maybeSingle(),
  );

const zoneOf = async (client: Client, userId: string) => safeTimeZone((await loadMe(client, userId)).timezone);

/** What "Progreso" of the habit's log needs. `failed`: whether today is logged is unknown, so a retry line, never a guess. */
async function loadProgress(client: Client, userId: string, habit: { id: string } & QuantityColumns, logType: LogType, today: LocalDate) {
  const from = logWindowStart(today);
  const todayEntry = async (): Promise<{ logged: boolean } | null> => {
    const row = read(await client.from("checkins").select("id").eq("habit_id", habit.id).eq("local_date", today).maybeSingle());
    if (!row) return null;
    const res = await countLogged(client, logType, row.id);
    if (!res.ok) throw new CountFailed();
    return { logged: res.logged };
  };
  switch (logType) {
    case "none":
      return null;
    case "reading": {
      const [{ books, entries }, entry] = await Promise.all([loadReadingData(client, userId, from), todayEntry()]);
      // a book last read before the window: its last entry, instead of page 0
      const book = currentBook(books, entries);
      let knownPage: number | null = null;
      if (book && !entries.some((e) => e.bookId === book.id)) {
        const { data } = await client.from("reading_entries").select("to_page").eq("user_id", userId).eq("book_id", book.id).order("local_date", { ascending: false }).order("id", { ascending: false }).limit(1);
        knownPage = data?.[0]?.to_page ?? null;
      }
      return { kind: "reading" as const, books, entries, todayEntry: entry, knownPage };
    }
    case "workout": {
      const [log, visits, entry, pendingDate] = await Promise.all([loadWorkoutData(client, userId, from), loadVisitDates(client, userId, from), todayEntry(), unloggedWorkoutDate(client, userId, habit.id)]);
      return { kind: "workout" as const, ...log, visits, todayEntry: entry, pendingDate };
    }
    case "time": {
      const [entries, entry] = await Promise.all([loadTimeData(client, userId, from), todayEntry()]);
      return { kind: "time" as const, entries, todayEntry: entry };
    }
    case "watch": {
      const [{ media, entries }, entry] = await Promise.all([loadWatchData(client, userId, from, habit.id), todayEntry()]);
      // episodes seen before the window: the whole history of the series in progress
      const series = currentSeries(media, entries);
      return { kind: "watch" as const, media, entries, todayEntry: entry, seenEpisodes: series ? await loadSeenEpisodes(client, userId, series.id) : null };
    }
    case "cardio": {
      const [entries, entry] = await Promise.all([loadCardioData(client, userId, from, habit.id), todayEntry()]);
      return { kind: "cardio" as const, entries, todayEntry: entry };
    }
    case "quantity": {
      const config = quantityConfigOf(habit);
      return config ? { kind: "quantity" as const, config, ...(await loadQuantityData(client, userId, habit.id, from)) } : null;
    }
  }
}
class CountFailed extends Error {}

/** The habit's page, except its calendar (one read per month, below). Null when it is not a live habit of this person. */
export async function loadHabitDetail(client: Client, userId: string, id: string) {
  const zone = zoneOf(client, userId);
  const todayRead = zone.then((z) => localDate(new Date(), z));
  todayRead.catch(() => undefined);
  const [timezone, habit, freezes, goals, first] = await Promise.all([
    zone,
    readHabit(client, userId, id),
    claimFreezes(client), // applies pending streak freezes before the streak is counted
    loadGoalsResult(client as never, userId, todayRead, id),
    loadFirstCheckinDate(client as never, userId, [id]),
  ]);
  if (!habit) return null;
  const today = localDate(new Date(), timezone);
  const logType: LogType = (LOG_TYPES as readonly string[]).includes(habit.log_type) ? (habit.log_type as LogType) : "none";
  const { from, limit } = streakWindow(today);
  const [checkins, progress] = await Promise.all([
    client.from("checkins").select("local_date").eq("habit_id", id).is("rejected_at", null).gte("local_date", from).order("local_date", { ascending: false }).limit(limit),
    loadProgress(client, userId, habit, logType, today).catch((e: unknown) => {
      if (e instanceof CountFailed) return { kind: "failed" as const };
      throw e;
    }),
  ]);
  const dates = readRows(checkins).map((c) => c.local_date);
  const frequency = frequencyFromRow(habit);
  return {
    id: habit.id,
    name: habit.name,
    icon: habit.icon,
    color: toHabitColor(habit.color),
    visibility: habit.visibility as Visibility,
    requiresPhoto: habit.requires_photo,
    logType,
    frequency,
    timezone,
    today,
    earliest: earliestMonth([first, localDate(new Date(habit.created_at), timezone)], monthOf(today)),
    streaks: habitStreaks(frequency, dates, today, freezes?.byHabit.get(id) ?? [], freezes?.schedules.get(id)),
    weeks: weeklyCounts(dates, 8, today),
    goals,
    progress,
  };
}
export type HabitDetail = NonNullable<Awaited<ReturnType<typeof loadHabitDetail>>>;
export type HabitProgress = NonNullable<HabitDetail["progress"]>;

/** The habit's days of one month, with the detail of every log. */
export async function loadHabitMonth(client: Client, userId: string, id: string, month: MonthKey): Promise<Record<LocalDate, HabitDay[]>> {
  const [timezone, habit, freezes] = await Promise.all([zoneOf(client, userId), readHabit(client, userId, id), claimFreezes(client)]);
  if (!habit) return {};
  return loadMonthDays(client as never, { userId, habits: [habit], month, today: localDate(new Date(), timezone), timezone, includeLogs: true, frozen: freezes?.byHabit, schedules: freezes?.schedules });
}

/** "Ver por meses": the last twelve months, the current one first. */
export async function loadHabitMonths(client: Client, userId: string, id: string): Promise<MonthOverview[]> {
  const [timezone, habit, freezes, first] = await Promise.all([zoneOf(client, userId), readHabit(client, userId, id), claimFreezes(client), loadFirstCheckinDate(client as never, userId, [id])]);
  if (!habit) return [];
  const today = localDate(new Date(), timezone);
  const since = localDate(new Date(habit.created_at), timezone);
  const rows = readRows(await client.from("checkins").select("local_date").eq("habit_id", id).is("rejected_at", null).gte("local_date", addDays(today, -HISTORY_DAYS)));
  const done = Object.fromEntries(rows.map((c) => [c.local_date, 1]));
  const thisMonth = monthOf(today);
  return recentMonths(thisMonth, earliestMonth([first, since], thisMonth), OVERVIEW_MONTHS).map((m) =>
    monthOverview(m, done, [{ since, weekdays: habit.weekdays, schedule: freezes?.schedules.get(id) }], today),
  );
}

/** The edit form's draft: a live habit, or one waiting for its start day (stored archived with `starts_on`). Null when neither. */
export async function loadHabitDraft(client: Client, userId: string, id: string) {
  const habit = read(
    await client
      .from("habits")
      .select("id,name,icon,visibility,requires_photo,frequency_type,target_per_week,weekdays,preset,color,log_type,quantity_unit,quantity_label,quantity_target,quantity_step,quantity_display,glass_ml,reminder_time,starts_on")
      .eq("id", id)
      .eq("user_id", userId)
      .or("archived_at.is.null,starts_on.not.is.null")
      .maybeSingle(),
  );
  if (!habit) return null;
  const [items, inChallenge, timezone] = await Promise.all([
    client.from("habit_items").select("label,requires_photo,position").eq("habit_id", id).is("archived_at", null).order("position"),
    // in a live challenge a quantity habit keeps its unit and cannot lower its goal
    habit.log_type === "quantity" ? habitInOpenChallenge(client, id) : false,
    zoneOf(client, userId),
  ]);
  const draft: HabitDraft = {
    name: habit.name,
    icon: habit.icon as IconKey,
    frequency: frequencyFromRow(habit),
    requiresPhoto: habit.requires_photo,
    items: readRows(items).map((i) => ({ label: i.label, requiresPhoto: i.requires_photo })),
    visibility: habit.visibility as Visibility,
    logType: habit.log_type as LogType,
    preset: habit.preset as PresetKey | null,
    color: toHabitColor(habit.color),
    quantity: quantityConfigOf(habit),
    reminderTime: habit.reminder_time ? habit.reminder_time.slice(0, 5) : null, // "HH:MM:SS" in the database
    startsOn: habit.starts_on,
  };
  return { draft, scheduled: habit.starts_on !== null, lockedReason: inChallenge ? QUANTITY_LOCKED : null, timezone };
}

/** Archived habits, last archived first. One waiting for its start day lives in Hoy, not here. */
export async function loadArchived(client: Client, userId: string) {
  return readRows(await client.from("habits").select("id,name,icon").eq("user_id", userId).not("archived_at", "is", null).is("starts_on", null).order("archived_at", { ascending: false }));
}

/** Metas: the goals, the habits a new one can use and the month of outings (its own row may fail alone). */
export async function loadMetas(client: Client, userId: string) {
  const rpc: Rpc = async (fn, args) => {
    const { data, error } = args ? await client.rpc(fn, args as never) : await client.rpc(fn);
    return { data, error: error ? { message: error.message } : null };
  };
  const timezone = zoneOf(client, userId);
  const today = timezone.then((z) => localDate(new Date(), z));
  today.catch(() => undefined);
  const [goals, habits, month] = await Promise.all([
    loadGoalsResult(client as never, userId, today),
    client.from("habits").select("id,name").eq("user_id", userId).is("archived_at", null).order("position").order("created_at"),
    loadMyMonth(rpc),
  ]);
  if (!goals.ok) throw new Error("goals"); // never cards with zero progress: the last good copy, or the retry
  return { today: await today, goals: goals.goals, habits: readRows(habits), outings: month.ok ? { ok: true as const, completed: month.data.completed } : { ok: false as const } };
}
