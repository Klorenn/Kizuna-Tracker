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
 * Users whose reminder this cron tick sends (see reminderSlot: the tick at or before the reminder time)
 * and who still have something to do. `localDate` is the reminder's local day, the once-per-day marker.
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
 * The local date a reminder at `hhmm` (in `timeZone`) is sent for on this cron tick; null when another
 * tick sends it. The cron ticks every `windowMinutes` (*\/15), so a tick at local time t (floored to its
 * quarter, in case it runs late) sends the reminders in [t, t + window): at most 14 minutes early, never
 * late. The window never crosses midnight, so the date is always the local today, the same day SQL
 * computes "pending" for (a 23:50 reminder goes on the 23:45 tick, not on 00:00 for the day before).
 */
export function reminderSlot(timeZone: string, hhmm: string, now: Date, windowMinutes = 15): string | null {
  const local = new TZDate(now, timeZone)
  if (Number.isNaN(local.getTime())) return null
  const tick = Math.floor((local.getHours() * 60 + local.getMinutes()) / windowMinutes) * windowMinutes
  const at = minutesOfDay(hhmm)
  if (at < tick || at >= tick + windowMinutes) return null
  return format(local, 'yyyy-MM-dd')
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
