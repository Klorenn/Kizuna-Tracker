'use server'

import { revalidatePath } from 'next/cache'
import { requireAdmin } from '@/lib/admin/require-admin'
import { isFeedbackStatus } from '@/lib/feedback/feedback'
import { createAdminClient } from '@/lib/supabase/admin'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** Server actions are public POST endpoints: re-check the admin gate here, never trust the page. */
export async function setFeedbackStatus(formData: FormData): Promise<void> {
  await requireAdmin()

  const id = formData.get('id')
  const status = formData.get('status')
  if (typeof id !== 'string' || !UUID.test(id) || !isFeedbackStatus(status)) return

  const { error } = await createAdminClient()
    .from('feedback')
    .update({ status, updated_at: new Date().toISOString() })
    .eq('id', id)
  if (error) return
  revalidatePath('/admin/reportes')
  revalidatePath('/admin')
}
