import { reminderSlot } from '@/lib/reminders'

/** A live habit with its own reminder time, still pending in its owner's local today. */
export type HabitReminderCandidate = {
  userId: string
  timezone: string
  habitId: string
  habitName: string
  /** `HH:MM` or `HH:MM:SS`, as stored in habits.reminder_time. */
  reminderTime: string
}

export type DueHabitReminder = { userId: string; habitId: string; habitName: string; localDate: string }

/** Habits whose local reminder time fell in the last cron window; `localDate` is the once-per-day marker. */
export function dueHabitReminders(cands: HabitReminderCandidate[], now: Date, windowMinutes = 15): DueHabitReminder[] {
  const out: DueHabitReminder[] = []
  for (const c of cands) {
    const localDate = reminderSlot(c.timezone, c.reminderTime, now, windowMinutes)
    if (localDate) out.push({ userId: c.userId, habitId: c.habitId, habitName: c.habitName, localDate })
  }
  return out
}

export type HabitReminderDeps = {
  load: () => Promise<HabitReminderCandidate[]>
  /** Claims the (habit, local day) slots; returns only the ones this call won. */
  claim: (due: DueHabitReminder[]) => Promise<DueHabitReminder[]>
  notify: (userId: string, payload: { habit_id: string; habit_name: string }) => Promise<void>
}

/** "Te falta Leer hoy" at each habit's own local time. Returns how many were sent. */
export async function runHabitReminders(deps: HabitReminderDeps, now: Date): Promise<number> {
  const due = dueHabitReminders(await deps.load(), now)
  if (due.length === 0) return 0
  const won = await deps.claim(due)
  for (let i = 0; i < won.length; i += 10) {
    await Promise.all(won.slice(i, i + 10).map((d) => deps.notify(d.userId, { habit_id: d.habitId, habit_name: d.habitName })))
  }
  return won.length
}
