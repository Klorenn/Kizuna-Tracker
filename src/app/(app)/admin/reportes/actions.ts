'use server'

import { revalidatePath } from 'next/cache'
import { notFound } from 'next/navigation'
import { isAdminUser } from '@/lib/client-errors/admin'
import { isFeedbackStatus } from '@/lib/feedback/feedback'
import { createAdminClient } from '@/lib/supabase/admin'
import { createServerClient } from '@/lib/supabase/server'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** Server actions are public POST endpoints: re-check the admin gate here, never trust the page. */
export async function setFeedbackStatus(formData: FormData): Promise<void> {
  const supabase = await createServerClient()
  const { data } = await supabase.auth.getUser()
  if (!isAdminUser(data?.user?.id, process.env.ADMIN_USER_IDS)) notFound()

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
