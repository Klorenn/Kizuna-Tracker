import { NextResponse } from 'next/server'
import { authorizeCronRequest } from '@/lib/cron-auth'
import { notify, pushPendingNotifications } from '@/lib/notify'
import { checkPushReceipts, supabaseReceiptDeps } from '@/lib/push-receipts'
import { dueReminderEntries, remindersAfterStreakRisk } from '@/lib/reminders'
import { claimReminders, loadReminderCandidates } from '@/lib/reminders-repo'
import { runHabitReminders } from '@/lib/habit-reminders'
import { habitReminderDeps } from '@/lib/habit-reminders-repo'
import { loadSentNotifications } from '@/lib/notification-log-repo'
import { outingNudgeDeps } from '@/lib/outing-nudge-repo'
import { runOutingMonthNudge } from '@/lib/outing-nudge'
import { runScheduledNotifications } from '@/lib/scheduled-notifications'
import { createAdminClient } from '@/lib/supabase/admin'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
export const maxDuration = 60

export async function POST(request: Request) {
  if (!(await authorizeCronRequest(request))) return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  try {
    const db = createAdminClient()
    const now = new Date()
    // 0) habits whose start day has come in their owner's zone go live, before any reminder looks at
    //    them. Never fails the cron: Hoy starts them too when the owner opens the app.
    let startedHabits: number | null = null
    try {
      const { data, error } = await db.rpc('activate_due_habits')
      if (error) console.error('habit activation failed', error.message)
      else startedHabits = data
    } catch (e) {
      console.error('habit activation failed', e)
    }
    // 1) push notifications inserted by SQL (photo_rejected) or by the debts cron (new_debt)
    const swept = await pushPendingNotifications()
    // 2) evening pushes: streak at risk (daily 20:00 local) and weekly summary (Sunday 21:00 local)
    const scheduled = await runScheduledNotifications(db, now)
    // 3) daily reminders, minus users whose streak_risk for that local day is already logged (both
    //    default to 20:00 local). From the log, not this run: a retried run must skip them too.
    const dueAll = dueReminderEntries(await loadReminderCandidates(db), now)
    const due = remindersAfterStreakRisk(dueAll, dueAll.length ? await loadSentNotifications(db, 'streak_risk', dueAll) : [])
    const targets = await claimReminders(db, due) // once per user per local date
    for (let i = 0; i < targets.length; i += 10) {
      await Promise.all(targets.slice(i, i + 10).map((id) => notify(id, 'reminder', {})))
    }
    // 3b) per-habit reminders at each habit's own local time ("Te falta Leer hoy"); the daily one above
    //     already skips habits with their own time. Never fails the cron.
    let habitReminders: number | null = null
    try {
      habitReminders = await runHabitReminders(habitReminderDeps(db), now)
    } catch (e) {
      console.error('habit reminders failed', e)
    }
    let monthNudges: number | null = null
    try {
      monthNudges = await runOutingMonthNudge(outingNudgeDeps(db), now)
    } catch (e) {
      console.error('outing month nudge failed', e)
    }
    // 4) Expo receipts of the tickets sent 15+ minutes ago (dead tokens are deleted); never fails the cron
    const receipts = await checkPushReceipts(supabaseReceiptDeps(db)).catch((e) => {
      console.error('receipts failed', e)
      return null
    })
    // 5) retention of client_errors (30 days): one indexed delete; never fails the cron
    let purgedErrors: number | null = null
    try {
      const { data, error } = await db.rpc('purge_client_errors')
      purgedErrors = error ? null : data
    } catch (e) {
      console.error('client_errors purge failed', e)
    }
    return NextResponse.json({ startedHabits, swept, reminded: targets.length, habitReminders, ...scheduled, monthNudges, receipts, purgedErrors })
  } catch (e) {
    console.error('reminders failed', e)
    return NextResponse.json({ error: 'failed' }, { status: 500 })
  }
}
