import 'server-only'
import type { Json } from '@/lib/supabase/database.types'
import { notificationView, type NotificationType } from '@/lib/notification-copy'
import { MAX_CONCURRENCY, sendPush } from '@/lib/push'

type Row = { id: string; user_id: string; type: string; payload: Json }

function asPayload(p: Json): Record<string, unknown> {
  return p && typeof p === 'object' && !Array.isArray(p) ? (p as Record<string, unknown>) : {}
}

/**
 * Claims rows (pushed_at null -> now) and pushes the ones this call won. The conditional
 * update is the idempotency guard: two concurrent senders can never both push the same row.
 * Delivery is at-most-once by design: pushed_at is stamped BEFORE sending, so a crash mid-send
 * drops that push (the in-app notification row still exists) instead of ever sending it twice.
 */
async function claimAndPush(db: Awaited<ReturnType<typeof admin>>, ids: string[]): Promise<void> {
  if (ids.length === 0) return
  const { data } = await db
    .from('notifications')
    .update({ pushed_at: new Date().toISOString() })
    .in('id', ids)
    .is('pushed_at', null)
    .select('id,user_id,type,payload')
  const rows = (data ?? []) as Row[]
  for (let i = 0; i < rows.length; i += MAX_CONCURRENCY) {
    await Promise.all(
      rows.slice(i, i + MAX_CONCURRENCY).map((r) => sendPush(r.user_id, notificationView(r.type, asPayload(r.payload)))),
    )
  }
}

async function admin() {
  const { createAdminClient } = await import('@/lib/supabase/admin')
  return createAdminClient()
}

/**
 * Stores an in-app notification and pushes it to the user's devices. Never throws: a
 * failed notification must not undo the action that caused it. With `defer`, only the row
 * insert is awaited; the push runs after the response (next/server `after`), so a slow push
 * service never delays a user action. Anything lost is swept by the reminders cron.
 */
export async function notify(
  userId: string,
  type: NotificationType,
  payload: Record<string, unknown>,
  opts: { defer?: boolean } = {},
): Promise<void> {
  try {
    const db = await admin()
    const { data, error } = await db
      .from('notifications')
      .insert({ user_id: userId, type, payload: payload as Json })
      .select('id')
      .single()
    if (error || !data) throw error ?? new Error('no row')
    const push = () => claimAndPush(db, [data.id]).catch((e) => console.error('push failed', e))
    if (opts.defer) {
      try {
        const { after } = await import('next/server')
        after(push)
        return
      } catch {
        void push() // outside a request scope: fire and forget
        return
      }
    }
    await push()
  } catch (e) {
    console.error('notify failed', type, e)
  }
}

/**
 * Pushes notifications inserted outside notify() (e.g. photo_rejected from the reject_checkin
 * RPC). Called by the reminders cron every 15 minutes; rows older than a day are skipped.
 */
export async function pushPendingNotifications(): Promise<number> {
  const db = await admin()
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString()
  const { data, error } = await db
    .from('notifications')
    .select('id')
    .is('pushed_at', null)
    .gte('created_at', since)
    .order('created_at')
    .limit(200)
  if (error) throw error
  const ids = (data ?? []).map((r) => r.id)
  await claimAndPush(db, ids)
  return ids.length
}

/**
 * Pushes the user's not-yet-pushed rows of one type written by SQL (e.g. invite_joined from
 * accept_invite) right away instead of waiting for the cron sweep. The claim in claimAndPush keeps it
 * at-most-once even if called twice. Never throws.
 */
export async function pushUnsent(userId: string, type: NotificationType, opts: { defer?: boolean } = {}): Promise<void> {
  const run = async () => {
    const db = await admin()
    const since = new Date(Date.now() - 60 * 60 * 1000).toISOString()
    const { data, error } = await db
      .from('notifications')
      .select('id')
      .eq('user_id', userId)
      .eq('type', type)
      .is('pushed_at', null)
      .gte('created_at', since)
      .limit(20)
    if (error) throw error
    await claimAndPush(db, (data ?? []).map((r) => r.id))
  }
  const safe = () => run().catch((e) => console.error('pushUnsent failed', type, e))
  if (opts.defer) {
    try {
      const { after } = await import('next/server')
      after(safe)
      return
    } catch {
      void safe()
      return
    }
  }
  await safe()
}
