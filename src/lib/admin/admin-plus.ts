import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/lib/supabase/database.types'

export const ADMIN_PLUS_REASON = 'Admin'

type Db = Pick<SupabaseClient<Database>, 'from'>

/** Admins this server instance already checked: the grant is looked up once, not on every page. */
const ensured = new Set<string>()

/**
 * An admin always has Kizuna Plus. Rather than teach every Plus check (web, the has_plus SQL function
 * behind the streak-freeze allowance, the native app) who the admins are, the admin gets a real owner
 * gift with no end date: one unrevoked `plus_grants` row with expires_at null. Idempotent: nothing is
 * written when one exists. Returns true when the admin has the gift after the call.
 *
 * Removing someone from ADMIN_USER_IDS does not take the gift away: revoke it from the admin panel.
 */
export async function ensureAdminPlusWith(db: Db, userId: string): Promise<boolean> {
  const { data, error } = await db
    .from('plus_grants')
    .select('id')
    .eq('user_id', userId)
    .is('revoked_at', null)
    .is('expires_at', null)
    .limit(1)
  if (error) return false
  if (data && data.length > 0) return true
  const { error: insertError } = await db.from('plus_grants').insert({ user_id: userId, expires_at: null, reason: ADMIN_PLUS_REASON })
  return !insertError
}

/** `ensureAdminPlusWith` with the service client, remembered per server instance. Never throws. */
export async function ensureAdminPlus(userId: string): Promise<void> {
  if (ensured.has(userId)) return
  try {
    const { createAdminClient } = await import('@/lib/supabase/admin')
    if (await ensureAdminPlusWith(createAdminClient(), userId)) ensured.add(userId)
  } catch (e) {
    console.error('ensureAdminPlus failed', e instanceof Error ? e.message : e)
  }
}
