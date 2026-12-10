import { beforeEach, describe, expect, it, vi } from 'vitest'

const ADMIN = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const OTHER = '22222222-2222-4222-8222-222222222222'

const m = vi.hoisted(() => ({
  order: [] as string[],
  getUser: vi.fn(),
  current: vi.fn(),
  update: vi.fn(),
  insert: vi.fn(),
  revalidateTag: vi.fn(),
  revalidatePath: vi.fn(),
}))

vi.mock('server-only', () => ({}))
vi.mock('next/cache', () => ({ revalidateTag: m.revalidateTag, revalidatePath: m.revalidatePath }))
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
  redirect: (url: string) => {
    throw new Error('NEXT_REDIRECT:' + url)
  },
}))
vi.mock('@/lib/supabase/server', () => ({
  createServerClient: async () => ({
    auth: {
      getUser: (...a: unknown[]) => {
        m.order.push('gate')
        return m.getUser(...a)
      },
    },
  }),
}))
vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => {
    m.order.push('client')
    return {
      from: (t: string) => {
        if (t === 'admin_actions') return { insert: m.insert }
        if (t === 'app_settings') {
          return {
            select: () => ({ eq: () => ({ maybeSingle: async () => m.current() }) }),
            update: (row: unknown) => ({ eq: async () => m.update(row) }),
          }
        }
        throw new Error('unexpected table ' + t)
      },
    }
  },
}))

import { saveSettings } from '@/app/(admin)/admin/ajustes/actions'

const row = {
  announcement_text: null,
  announcement_tone: 'info',
  announcement_active: false,
  maintenance: false,
  maintenance_message: null,
  signups_open: true,
  min_android_version: null,
}

function form(o: Record<string, string>) {
  const fd = new FormData()
  for (const [k, v] of Object.entries(o)) fd.set(k, v)
  return fd
}
const valid = () => form({ announcementText: 'Hola', announcementTone: 'info', announcementActive: 'on', signupsOpen: 'on', minAndroidVersion: '' })
const to = (q: string) => `NEXT_REDIRECT:/admin/ajustes?${q}`

beforeEach(() => {
  vi.clearAllMocks()
  m.order.length = 0
  process.env.ADMIN_USER_IDS = ADMIN
  m.getUser.mockResolvedValue({ data: { user: { id: ADMIN } } })
  m.current.mockResolvedValue({ data: row, error: null })
  m.update.mockResolvedValue({ error: null })
  m.insert.mockResolvedValue({ error: null })
})

describe('saveSettings', () => {
  it('non-admin -> notFound, no client, no writes', async () => {
    m.getUser.mockResolvedValue({ data: { user: { id: OTHER } } })
    await expect(saveSettings(valid())).rejects.toThrow('NEXT_NOT_FOUND')
    expect(m.order).toEqual(['gate'])
    expect(m.update).not.toHaveBeenCalled()
    expect(m.insert).not.toHaveBeenCalled()
  })
  it('gates before anything else', async () => {
    await expect(saveSettings(valid())).rejects.toThrow('NEXT_REDIRECT')
    expect(m.order[0]).toBe('gate')
  })
  it('invalid form -> error, no writes', async () => {
    await expect(saveSettings(form({ announcementTone: 'danger' }))).rejects.toThrow(to('error=invalid'))
    expect(m.update).not.toHaveBeenCalled()
  })
  it('active announcement without text -> announcement_empty', async () => {
    await expect(saveSettings(form({ announcementTone: 'info', announcementActive: 'on' }))).rejects.toThrow(to('error=announcement_empty'))
    expect(m.update).not.toHaveBeenCalled()
  })
  it('turning maintenance on without confirm -> confirm_needed', async () => {
    const fd = valid()
    fd.set('maintenance', 'on')
    await expect(saveSettings(fd)).rejects.toThrow(to('error=confirm_needed'))
    expect(m.update).not.toHaveBeenCalled()
  })
  it('read failure -> failed', async () => {
    m.current.mockResolvedValue({ data: null, error: { message: 'x' } })
    await expect(saveSettings(valid())).rejects.toThrow(to('error=failed'))
    expect(m.update).not.toHaveBeenCalled()
  })
  it('no change -> unchanged, no write, no audit', async () => {
    m.current.mockResolvedValue({ data: { ...row, announcement_text: 'Hola', announcement_active: true }, error: null })
    await expect(saveSettings(valid())).rejects.toThrow(to('ok=unchanged'))
    expect(m.update).not.toHaveBeenCalled()
    expect(m.insert).not.toHaveBeenCalled()
  })
  it('saves, audits what changed and revalidates', async () => {
    await expect(saveSettings(valid())).rejects.toThrow(to('ok=saved'))
    expect(m.update).toHaveBeenCalledWith(
      expect.objectContaining({ announcement_text: 'Hola', announcement_active: true, maintenance: false, signups_open: true, updated_by: ADMIN }),
    )
    expect(m.insert).toHaveBeenCalledWith({ admin_id: ADMIN, target_user_id: ADMIN, action: 'update_settings', detail: 'Aviso: activado, texto' })
    expect(m.revalidateTag).toHaveBeenCalledWith('app-settings')
    expect(m.revalidatePath).toHaveBeenCalledWith('/admin/ajustes')
  })
  it('maintenance on with confirm saves', async () => {
    const fd = valid()
    fd.set('maintenance', 'on')
    fd.set('confirm', 'on')
    await expect(saveSettings(fd)).rejects.toThrow(to('ok=saved'))
    expect(m.update).toHaveBeenCalledWith(expect.objectContaining({ maintenance: true }))
  })
  it('update failure -> failed, no audit', async () => {
    m.update.mockResolvedValue({ error: { message: 'x' } })
    await expect(saveSettings(valid())).rejects.toThrow(to('error=failed'))
    expect(m.insert).not.toHaveBeenCalled()
  })
  it('audit failure -> audit_failed, still revalidates', async () => {
    m.insert.mockResolvedValue({ error: { message: 'x' } })
    await expect(saveSettings(valid())).rejects.toThrow(to('error=audit_failed'))
    expect(m.revalidateTag).toHaveBeenCalledWith('app-settings')
  })
})
