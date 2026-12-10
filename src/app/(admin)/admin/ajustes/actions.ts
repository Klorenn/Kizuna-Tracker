'use server'

import { revalidatePath, revalidateTag } from 'next/cache'
import { redirect } from 'next/navigation'
import { requireAdmin } from '@/lib/admin/require-admin'
import { APP_SETTINGS_TAG, parseSettingsForm, publicSettingsFrom, settingsChangeDetail, type SettingsCode } from '@/lib/app-settings'
import { createAdminClient } from '@/lib/supabase/admin'

function done(code: SettingsCode, ok: boolean): never {
  redirect(`/admin/ajustes?${ok ? 'ok' : 'error'}=${code}`)
}

/** Server actions are public POST endpoints: requireAdmin first, then read, validate, write, audit, revalidate. */
export async function saveSettings(fd: FormData): Promise<never> {
  const { userId: adminId } = await requireAdmin()
  const admin = createAdminClient()

  const { data: current, error: readError } = await admin
    .from('app_settings')
    .select('announcement_text, announcement_tone, announcement_active, maintenance, maintenance_message, signups_open, min_android_version')
    .eq('id', true)
    .maybeSingle()
  if (readError || !current) done('failed', false)
  const prev = publicSettingsFrom(current)

  const parsed = parseSettingsForm(fd, { maintenanceWasOn: prev.maintenance })
  if (!parsed.ok) done(parsed.code, false)
  const next = parsed.value
  const detail = settingsChangeDetail(prev, next)
  if (!detail) done('unchanged', true)

  const { error: updateError } = await admin
    .from('app_settings')
    .update({
      announcement_text: next.announcementText,
      announcement_tone: next.announcementTone,
      announcement_active: next.announcementActive,
      maintenance: next.maintenance,
      maintenance_message: next.maintenanceMessage,
      signups_open: next.signupsOpen,
      min_android_version: next.minAndroidVersion,
      updated_at: new Date().toISOString(),
      updated_by: adminId,
    })
    .eq('id', true)
  if (updateError) done('failed', false)

  revalidateTag(APP_SETTINGS_TAG)
  revalidatePath('/admin/ajustes')
  const { error: auditError } = await admin
    .from('admin_actions')
    .insert({ admin_id: adminId, target_user_id: adminId, action: 'update_settings', detail })
  if (auditError) done('audit_failed', false)
  done('saved', true)
}
