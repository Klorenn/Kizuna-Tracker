import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { FAIL_OPEN_SETTINGS, type PublicSettings } from '@/lib/app-settings'

const ADMIN = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const m = vi.hoisted(() => ({ settings: vi.fn(), getUser: vi.fn() }))

vi.mock('server-only', () => ({}))
vi.mock('next/headers', () => ({ headers: async () => new Headers({ 'user-agent': 'Mozilla/5.0 Chrome/126' }) }))
vi.mock('@serwist/turbopack/react', () => ({ SerwistProvider: (p: { children: never }) => p.children }))
vi.mock('next/link', () => ({ default: (p: Record<string, unknown>) => createElement('a', { href: p.href as string }, p.children as never) }))
vi.mock('next/navigation', () => ({ usePathname: () => '/', useRouter: () => ({ refresh: () => {}, prefetch: () => {} }) }))
vi.mock('@/app/(app)/habitos/actions', () => ({ checkInOn: async () => ({ ok: true }), undoCheckIn: async () => ({ ok: true }) }))
vi.mock('@/lib/app-settings.server', () => ({ readPublicSettings: async () => m.settings() }))
vi.mock('@/lib/supabase/server', () => ({ createServerClient: async () => ({ auth: { getUser: m.getUser } }) }))

import AppLayout from '@/app/(app)/layout'

const page = createElement('p', null, 'contenido')
const render = async () => renderToStaticMarkup(await AppLayout({ children: page }))
const set = (o: Partial<PublicSettings>) => m.settings.mockReturnValue({ ...FAIL_OPEN_SETTINGS, ...o })

beforeEach(() => {
  vi.clearAllMocks()
  process.env.ADMIN_USER_IDS = ADMIN
  set({})
  m.getUser.mockResolvedValue({ data: { user: null } })
})

describe('(app) layout and app settings', () => {
  it('nothing on: the app, no auth lookup', async () => {
    const html = await render()
    expect(html).toContain('contenido')
    expect(html).not.toContain('mantenimiento')
    expect(m.getUser).not.toHaveBeenCalled()
  })
  it('maintenance: visitors get the full-screen notice with the message, not the app', async () => {
    set({ maintenance: true, maintenanceMessage: 'Volvemos a las 18:00' })
    const html = await render()
    expect(html).toContain('Estamos haciendo mantenimiento')
    expect(html).toContain('Volvemos a las 18:00')
    expect(html).not.toContain('contenido')
    expect(html).not.toContain('aria-label="Principal"')
  })
  it('maintenance: a signed-in non-admin is blocked too', async () => {
    set({ maintenance: true })
    m.getUser.mockResolvedValue({ data: { user: { id: '22222222-2222-4222-8222-222222222222' } } })
    expect(await render()).toContain('Estamos haciendo mantenimiento')
  })
  it('maintenance: an admin sees the app plus the pill', async () => {
    set({ maintenance: true })
    m.getUser.mockResolvedValue({ data: { user: { id: ADMIN } } })
    const html = await render()
    expect(html).toContain('contenido')
    expect(html).toContain('Mantenimiento activo')
  })
  it('maintenance: an auth failure counts as not admin', async () => {
    set({ maintenance: true })
    m.getUser.mockRejectedValue(new Error('down'))
    expect(await render()).toContain('Estamos haciendo mantenimiento')
  })
})
