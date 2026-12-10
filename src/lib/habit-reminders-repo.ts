import 'server-only'
import type { DueHabitReminder, HabitReminderCandidate, HabitReminderDeps } from '@/lib/habit-reminders'
import { notify } from '@/lib/notify'
import { fetchAll } from '@/lib/paginate'
import type { createAdminClient } from '@/lib/supabase/admin'

type Db = ReturnType<typeof createAdminClient>

/** Every candidate of the `habit_reminder_candidates` SQL function, paged in a stable order (max_rows). */
export async function loadHabitReminderCandidates(db: Db): Promise<HabitReminderCandidate[]> {
  const rows = await fetchAll((from, to) => db.rpc('habit_reminder_candidates').order('habit_id').range(from, to))
  return rows.map((r) => ({
    userId: r.user_id,
    timezone: r.timezone,
    habitId: r.habit_id,
    habitName: r.habit_name,
    reminderTime: String(r.reminder_time),
  }))
}

const CLAIM_BATCH = 500
const kindOf = (habitId: string) => `habit_reminder:${habitId}`

/**
 * One notification_log slot per habit and local day (kind `habit_reminder:<habit id>`); returns the
 * reminders this call won, so a retried or overlapping cron run never sends one twice.
 */
export async function claimHabitReminders(db: Db, due: DueHabitReminder[]): Promise<DueHabitReminder[]> {
  const won = new Set<string>()
  for (let i = 0; i < due.length; i += CLAIM_BATCH) {
    const { data, error } = await db
      .from('notification_log')
      .upsert(
        due.slice(i, i + CLAIM_BATCH).map((d) => ({ user_id: d.userId, kind: kindOf(d.habitId), local_date: d.localDate })),
        { onConflict: 'user_id,kind,local_date', ignoreDuplicates: true },
      )
      .select('user_id,kind,local_date')
    if (error) throw error
    for (const r of data ?? []) won.add(`${r.user_id}|${r.kind}|${r.local_date}`)
  }
  return due.filter((d) => won.has(`${d.userId}|${kindOf(d.habitId)}|${d.localDate}`))
}

export function habitReminderDeps(db: Db): HabitReminderDeps {
  return {
    load: () => loadHabitReminderCandidates(db),
    claim: (due) => claimHabitReminders(db, due),
    notify: (userId, payload) => notify(userId, 'habit_reminder', payload),
  }
}
