import { TZDate } from '@date-fns/tz'
import { format } from 'date-fns'

export type ReminderCandidate = {
  id: string
  timezone: string
  /** `HH:MM` or `HH:MM:SS`, as stored in profiles.reminder_time. */
  reminderTime: string
  pendingToday: boolean
}

function minutesOfDay(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number)
  return h * 60 + m
}

export type DueReminder = { id: string; localDate: string }

/**
 * Users whose local reminder time falls in the last `windowMinutes` (modular, so a 23:55 reminder
 * still fires at 00:05) and who still have something to do. `localDate` is the local day the
 * reminder belongs to, used as the once-per-day marker.
 */
export function dueReminderEntries(users: ReminderCandidate[], now: Date, windowMinutes = 15): DueReminder[] {
  const out: DueReminder[] = []
  for (const u of users) {
    if (!u.pendingToday) continue
    const localDate = reminderSlot(u.timezone, u.reminderTime, now, windowMinutes)
    if (localDate) out.push({ id: u.id, localDate })
  }
  return out
}

/**
 * The local date a reminder at `hhmm` (in `timeZone`) belongs to when it fell in the last `windowMinutes`
 * (modular: 23:55 still fires at 00:05, for the day before); null when it is not due now.
 */
export function reminderSlot(timeZone: string, hhmm: string, now: Date, windowMinutes = 15): string | null {
  const local = new TZDate(now, timeZone)
  const elapsed = (((local.getHours() * 60 + local.getMinutes() - minutesOfDay(hhmm)) % 1440) + 1440) % 1440
  if (elapsed >= windowMinutes) return null
  return format(new TZDate(now.getTime() - elapsed * 60_000, timeZone), 'yyyy-MM-dd')
}

export function dueReminders(users: ReminderCandidate[], now: Date, windowMinutes = 15): string[] {
  return dueReminderEntries(users, now, windowMinutes).map((d) => d.id)
}

/**
 * The daily reminder defaults to 20:00, the same slot as the streak-at-risk push. A user whose
 * streak_risk for that same local day is already in notification_log heard from us tonight: drop
 * their generic reminder. Read from the log (not from this run), so a retried cron run agrees.
 */
export function remindersAfterStreakRisk(due: DueReminder[], streakRiskSent: DueReminder[]): DueReminder[] {
  if (streakRiskSent.length === 0) return due
  const sent = new Set(streakRiskSent.map((s) => `${s.id}|${s.localDate}`))
  return due.filter((d) => !sent.has(`${d.id}|${d.localDate}`))
}
