import { loadHistory, loadLogCards, loadResumenHabits } from "@/app/(app)/resumen/resumen-data";
import { monthOf, type MonthKey } from "@/domain/calendar";
import { localDate } from "@/domain/dates";
import { loadFirstCheckinDate, loadMonthDays, loadMonthWeights } from "@/lib/calendar-data";
import { loadPlusAccess } from "@/lib/subscription-access";
import { claimFreezes } from "@/lib/today-core";
import type { Client } from "../data/use-saved";
import { loadMe } from "../data/viewer";

/** Resumen without its calendar: every habit with its dates, so switching between them reads nothing. */
export async function loadResumen(client: Client, userId: string) {
  const web = client as never;
  const [me, rows, plus, freezes] = await Promise.all([
    loadMe(client, userId),
    loadResumenHabits(web, userId),
    loadPlusAccess(client),
    // applies pending streak freezes before any streak below is counted; null = none shown
    claimFreezes(client),
  ]);
  const today = localDate(new Date(), me.timezone);
  const [first, dates, cards] = await Promise.all([
    Promise.all(rows.map((h) => loadFirstCheckinDate(web, userId, [h.id]))),
    rows.length > 0 ? loadHistory(web, rows.map((h) => h.id), today, plus.hasPlus) : {},
    loadLogCards(web, userId, today, rows),
  ]);
  return {
    timezone: me.timezone,
    hasPlus: plus.hasPlus,
    freezes: freezes && { left: freezes.left, allowance: freezes.allowance },
    habits: rows.map((h, i) => ({
      ...h,
      frozen: freezes?.byHabit.get(h.id) ?? [],
      schedule: freezes?.schedules.get(h.id),
      first: first[i],
      dates: (dates as Record<string, string[]>)[h.id] ?? [],
    })),
    cards,
    cardsMonth: monthOf(today),
  };
}
export type Resumen = Awaited<ReturnType<typeof loadResumen>>;

/** The calendar of one month: the days of every habit and the person's own weigh-ins. */
export async function loadResumenMonth(client: Client, userId: string, { habits, timezone }: Pick<Resumen, "habits" | "timezone">, month: MonthKey) {
  const [days, weights] = await Promise.all([
    loadMonthDays(client as never, {
      userId,
      habits,
      month,
      today: localDate(new Date(), timezone),
      timezone,
      includeLogs: true,
      frozen: new Map(habits.map((h) => [h.id, h.frozen])),
      schedules: new Map(habits.flatMap((h) => (h.schedule ? [[h.id, h.schedule] as const] : []))),
    }),
    loadMonthWeights(client as never, userId, month),
  ]);
  return { days, weights };
}
