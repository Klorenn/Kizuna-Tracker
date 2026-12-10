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

/** Habits whose reminder this cron tick sends (see reminderSlot); `localDate` is the once-per-day marker. */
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
  notify: (userId: string, payload: { habit_names: string[] }) => Promise<void>
}

/**
 * "Te falta Leer hoy" at each habit's own local time; habits of one user due in the same run go in one
 * push ("Te faltan Leer y Agua hoy"). Returns how many pushes were sent.
 */
export async function runHabitReminders(deps: HabitReminderDeps, now: Date): Promise<number> {
  const due = dueHabitReminders(await deps.load(), now)
  if (due.length === 0) return 0
  const won = await deps.claim(due)
  const byUser = new Map<string, string[]>()
  for (const d of won) byUser.set(d.userId, [...(byUser.get(d.userId) ?? []), d.habitName])
  const users = [...byUser]
  for (let i = 0; i < users.length; i += 10) {
    await Promise.all(users.slice(i, i + 10).map(([userId, names]) => deps.notify(userId, { habit_names: names })))
  }
  return users.length
}
