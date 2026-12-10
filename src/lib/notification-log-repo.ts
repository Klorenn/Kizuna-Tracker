import 'server-only'
import type { ScheduledKind } from '@/lib/notification-targets-repo'
import type { createAdminClient } from '@/lib/supabase/admin'

type Db = ReturnType<typeof createAdminClient>

const CLAIM_BATCH = 500

/**
 * Claims the (user, kind, local date) slot; returns only the users this call won, so overlapping or
 * retried runs never send a second push for the same day. Batched: the returned rows are capped at
 * max_rows too, and a claimed user missing from the answer would never get today's push.
 */
export async function claimNotifications(
  db: Db,
  kind: ScheduledKind,
  entries: { id: string; localDate: string }[],
): Promise<string[]> {
  const won: string[] = []
  for (let i = 0; i < entries.length; i += CLAIM_BATCH) {
    const { data, error } = await db
      .from('notification_log')
      .upsert(
        entries.slice(i, i + CLAIM_BATCH).map((e) => ({ user_id: e.id, kind, local_date: e.localDate })),
        { onConflict: 'user_id,kind,local_date', ignoreDuplicates: true },
      )
      .select('user_id')
    if (error) throw error
    won.push(...(data ?? []).map((r) => r.user_id))
  }
  return won
}

const READ_BATCH = 200

/** The (user, local date) pairs among `entries` that already hold a `kind` row in notification_log. */
export async function loadSentNotifications(
  db: Db,
  kind: ScheduledKind,
  entries: { id: string; localDate: string }[],
): Promise<{ id: string; localDate: string }[]> {
  const wanted = new Set(entries.map((e) => `${e.id}|${e.localDate}`))
  const out: { id: string; localDate: string }[] = []
  for (let i = 0; i < entries.length; i += READ_BATCH) {
    const slice = entries.slice(i, i + READ_BATCH)
    const { data, error } = await db
      .from('notification_log')
      .select('user_id,local_date')
      .eq('kind', kind)
      .in('user_id', [...new Set(slice.map((e) => e.id))])
      .in('local_date', [...new Set(slice.map((e) => e.localDate))])
    if (error) throw error
    for (const r of data ?? []) {
      if (wanted.has(`${r.user_id}|${r.local_date}`)) out.push({ id: r.user_id, localDate: r.local_date })
    }
  }
  return out
}
