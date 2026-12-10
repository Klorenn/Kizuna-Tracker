'use server'

import { revalidatePath } from 'next/cache'
import { requireAdmin } from '@/lib/admin/require-admin'
import { createAdminClient } from '@/lib/supabase/admin'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

async function setResolved(formData: FormData, resolve: boolean): Promise<void> {
  const { userId } = await requireAdmin()

  const id = formData.get('id')
  if (typeof id !== 'string' || !UUID.test(id)) return

  const base = createAdminClient()
    .from('feedback')
    .update(resolve ? { resolved_at: new Date().toISOString(), resolved_by: userId } : { resolved_at: null, resolved_by: null })
    .eq('id', id)
  // Resolving twice must keep the first resolver and time.
  const { error } = await (resolve ? base.is('resolved_at', null) : base)
  if (error) return
  revalidatePath('/admin/reportes')
  revalidatePath('/admin')
}

export async function resolveFeedback(formData: FormData): Promise<void> {
  await requireAdmin()
  await setResolved(formData, true)
}

export async function reopenFeedback(formData: FormData): Promise<void> {
  await requireAdmin()
  await setResolved(formData, false)
}
