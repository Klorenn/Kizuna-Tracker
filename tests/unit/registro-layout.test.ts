import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({ open: true }))
vi.mock('server-only', () => ({}))
vi.mock('next/link', () => ({ default: (p: Record<string, unknown>) => createElement('a', { href: p.href as string }, p.children as never) }))
vi.mock('@/lib/app-settings.server', () => ({ readSignupsOpen: async () => m.open }))

import RegistroLayout from '@/app/(auth)/registro/layout'

const child = createElement('p', null, 'formulario')
const render = async () => renderToStaticMarkup(await RegistroLayout({ children: child }))

describe('registro layout', () => {
  it('open: renders the sign-up form', async () => {
    m.open = true
    expect(await render()).toContain('formulario')
  })
  it('closed: says so and links to login instead of the form', async () => {
    m.open = false
    const html = await render()
    expect(html).toContain('Los registros están cerrados por ahora.')
    expect(html).toContain('href="/login"')
    expect(html).not.toContain('formulario')
  })
})
