'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { canSuspend, grantDetail, grantErrorCode, parseHidden, parseGrant, parseId, parseSuspend, type AdminCode } from '@/lib/admin/actions'
import { requireAdmin } from '@/lib/admin/require-admin'
import { adminDeleteCheckinCode, adminDeleteHabitCode, proofPaths, removeProofs } from '@/lib/habit-delete'
import { createAdminClient } from '@/lib/supabase/admin'

type Admin = ReturnType<typeof createAdminClient>

function done(userId: string, code: AdminCode, ok: boolean): never {
  if (ok) revalidatePath('/admin')
  redirect(`/admin/usuarios/${userId}?${ok ? 'ok' : 'error'}=${code}`)
}

function bad(): never {
  redirect('/admin/usuarios?error=invalid')
}

async function audit(admin: Admin, adminId: string, userId: string, action: string, detail: string | null): Promise<boolean> {
  const { error } = await admin.from('admin_actions').insert({ admin_id: adminId, target_user_id: userId, action, detail })
  return !error
}

async function readProfile(admin: Admin, userId: string) {
  const { data, error } = await admin.from('profiles').select('username, deleted_at').eq('id', userId).maybeSingle()
  return { profile: data, error }
}

/** Server actions are public POST endpoints: requireAdmin first, then validate, guard, act, audit. */
export async function grantPlus(fd: FormData): Promise<never> {
  const { userId: adminId } = await requireAdmin()
  const p = parseGrant(fd)
  if (!p.ok) {
    const id = parseId(fd, 'userId')
    if (id) done(id, 'invalid', false)
    bad()
  }

  const admin = createAdminClient()
  const { profile, error } = await readProfile(admin, p.userId)
  if (error) done(p.userId, 'failed', false)
  if (!profile || !profile.username) done(p.userId, 'not_found', false)
  if (profile.deleted_at) done(p.userId, 'deleted', false)

  // p_months null = no end date. Generated types can't express a nullable SQL arg, hence the cast.
  const { error: rpcError } = await admin.rpc('grant_plus', {
    p_username: profile.username,
    p_months: p.months as number,
    p_reason: p.reason,
  })
  if (rpcError) done(p.userId, grantErrorCode(rpcError.message), false)
  if (!(await audit(admin, adminId, p.userId, 'grant_plus', grantDetail(p.months, p.reason)))) done(p.userId, 'audit_failed', false)
  done(p.userId, 'granted', true)
}

export async function revokePlusGrant(fd: FormData): Promise<never> {
  const { userId: adminId } = await requireAdmin()
  const userId = parseId(fd, 'userId')
  const grantId = parseId(fd, 'grantId')
  if (!userId) bad()
  if (!grantId || fd.get('confirm') !== 'on') done(userId, 'invalid', false)

  const admin = createAdminClient()
  const { data: grant, error } = await admin
    .from('plus_grants')
    .select('id, user_id')
    .eq('id', grantId)
    .eq('user_id', userId)
    .is('revoked_at', null)
    .maybeSingle()
  if (error) done(userId, 'failed', false)
  if (!grant || grant.user_id !== userId) done(userId, 'not_found', false)

  const { error: rpcError } = await admin.rpc('revoke_plus_grant', { p_id: grantId })
  if (rpcError) done(userId, 'failed', false)
  if (!(await audit(admin, adminId, userId, 'revoke_plus', grantId))) done(userId, 'audit_failed', false)
  done(userId, 'revoked', true)
}

export async function suspendUser(fd: FormData): Promise<never> {
  const { userId: adminId } = await requireAdmin()
  const p = parseSuspend(fd)
  if (!p.ok) {
    const id = parseId(fd, 'userId')
    if (id) done(id, 'invalid', false)
    bad()
  }
  // Destructive: the two-step ConfirmSubmit sends confirm=on; a bare POST without it does nothing.
  if (fd.get('confirm') !== 'on') done(p.userId, 'invalid', false)
  const guard = canSuspend(adminId, p.userId, process.env.ADMIN_USER_IDS)
  if (guard) done(p.userId, guard, false)

  const admin = createAdminClient()
  const { profile, error } = await readProfile(admin, p.userId)
  if (error) done(p.userId, 'failed', false)
  if (!profile) done(p.userId, 'not_found', false)
  if (profile.deleted_at) done(p.userId, 'deleted', false)

  const { error: banError } = await admin.auth.admin.updateUserById(p.userId, { ban_duration: '876000h' })
  if (banError) done(p.userId, 'failed', false)
  // The ban stands even if closing sessions fails; log it either way and report the gap.
  const { error: sessionsError } = await admin.rpc('admin_revoke_sessions', { p_user: p.userId })
  const logged = await audit(admin, adminId, p.userId, 'suspend', p.reason)
  // Open sessions are the more actionable gap, so they win over a failed audit.
  if (sessionsError) done(p.userId, 'sessions_failed', false)
  if (!logged) done(p.userId, 'audit_failed', false)
  done(p.userId, 'suspended', true)
}

export async function unsuspendUser(fd: FormData): Promise<never> {
  const { userId: adminId } = await requireAdmin()
  const userId = parseId(fd, 'userId')
  if (!userId) bad()

  const admin = createAdminClient()
  const { profile, error } = await readProfile(admin, userId)
  if (error) done(userId, 'failed', false)
  if (!profile) done(userId, 'not_found', false)
  if (profile.deleted_at) done(userId, 'deleted', false)

  const { error: unbanError } = await admin.auth.admin.updateUserById(userId, { ban_duration: 'none' })
  if (unbanError) done(userId, 'failed', false)
  if (!(await audit(admin, adminId, userId, 'unsuspend', null))) done(userId, 'audit_failed', false)
  done(userId, 'unsuspended', true)
}

/** Hides/shows an account from friend search and the Resumen stats (profiles.hidden_by_admin, admin-only; never touches the user's own discoverable switch). Reversible, so no confirm. */
export async function setUserHidden(fd: FormData): Promise<never> {
  const { userId: adminId } = await requireAdmin()
  const p = parseHidden(fd)
  if (!p.ok) {
    const id = parseId(fd, 'userId')
    if (id) done(id, 'invalid', false)
    bad()
  }

  const admin = createAdminClient()
  const { profile, error } = await readProfile(admin, p.userId)
  if (error) done(p.userId, 'failed', false)
  if (!profile) done(p.userId, 'not_found', false)
  if (profile.deleted_at) done(p.userId, 'deleted', false)

  const { error: updateError } = await admin.from('profiles').update({ hidden_by_admin: p.hidden }).eq('id', p.userId)
  if (updateError) done(p.userId, 'failed', false)
  if (!(await audit(admin, adminId, p.userId, 'set_hidden', p.hidden ? 'oculta' : 'visible'))) done(p.userId, 'audit_failed', false)
  done(p.userId, p.hidden ? 'hidden' : 'shown', true)
}

/**
 * Deletes one of the user's habits for good (admin_delete_habit: same in-use rules as the owner's
 * delete). The form must confirm; the habit must belong to the user on the page. Proof photos are
 * removed afterwards; a storage failure is logged and does not undo or fail the delete.
 */
export async function adminDeleteHabit(fd: FormData): Promise<never> {
  const { userId: adminId } = await requireAdmin()
  const userId = parseId(fd, 'userId')
  if (!userId) bad()
  const habitId = parseId(fd, 'habitId')
  if (!habitId || fd.get('confirm') !== 'on') done(userId, 'invalid', false)

  const admin = createAdminClient()
  const { data: habit, error } = await admin.from('habits').select('id').eq('id', habitId).eq('user_id', userId).maybeSingle()
  if (error) done(userId, 'failed', false)
  if (!habit) done(userId, 'not_found', false)

  const { data, error: rpcError } = await admin.rpc('admin_delete_habit', { p_id: habitId })
  if (rpcError) done(userId, adminDeleteHabitCode(rpcError.message), false)
  const row = data?.[0]
  const paths = proofPaths(row?.photo_paths)
  if (paths.length > 0) await removeProofs(admin, paths)
  const name = (row?.name ?? 'Hábito').slice(0, 200)
  if (!(await audit(admin, adminId, userId, 'delete_habit', name))) done(userId, 'audit_failed', false)
  done(userId, 'habit_deleted', true)
}

/**
 * Deletes one check-in so that day's habit is pending again. The form must confirm; the check-in
 * must belong to the user on the page. Proof photos are removed afterwards; a storage failure is
 * logged and does not undo or fail the delete.
 */
export async function adminDeleteCheckin(fd: FormData): Promise<never> {
  const { userId: adminId } = await requireAdmin()
  const userId = parseId(fd, 'userId')
  if (!userId) bad()
  const checkinId = parseId(fd, 'checkinId')
  if (!checkinId || fd.get('confirm') !== 'on') done(userId, 'invalid', false)

  const admin = createAdminClient()
  const { data: checkin, error } = await admin.from('checkins').select('id').eq('id', checkinId).eq('user_id', userId).maybeSingle()
  if (error) done(userId, 'failed', false)
  if (!checkin) done(userId, 'not_found', false)

  const { data, error: rpcError } = await admin.rpc('admin_delete_checkin', { p_id: checkinId })
  if (rpcError) done(userId, adminDeleteCheckinCode(rpcError.message), false)
  const row = data?.[0]
  const paths = proofPaths(row?.photo_paths)
  if (paths.length > 0) await removeProofs(admin, paths)
  const detail = `${row?.habit_name ?? 'Hábito'} · ${row?.local_date ?? ''}`.slice(0, 200)
  if (!(await audit(admin, adminId, userId, 'delete_checkin', detail))) done(userId, 'audit_failed', false)
  done(userId, 'checkin_deleted', true)
}
