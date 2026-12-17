import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { AdminNavList } from '@/components/admin/AdminNav'
import { adminSectionFor } from '@/lib/admin/nav'

const HREFS = ['/admin"', '/admin/usuarios"', '/admin/suscripciones"', '/admin/reportes"', '/admin/errores"', '/admin/novedades"', '/admin/ajustes"']

describe.each(['sidebar', 'tabs'] as const)('AdminNavList (%s)', (variant) => {
  const html = renderToStaticMarkup(AdminNavList({ current: 'usuarios', variant }))
  it('lists the seven sections in order (Ajustes last)', () => {
    const idx = HREFS.map((h) => html.indexOf(`href="${h}`))
    expect(idx.every((i) => i >= 0)).toBe(true)
    expect([...idx].sort((a, b) => a - b)).toEqual(idx)
  })
  it('marks only the current one', () => {
    expect(html.match(/aria-current="page"/g)).toHaveLength(1)
    expect(html).toMatch(/<a[^>]*href="\/admin\/usuarios"[^>]*aria-current="page"|<a[^>]*aria-current="page"[^>]*href="\/admin\/usuarios"/)
  })
  it('is a labelled nav landmark', () => {
    expect(html).toMatch(/^<nav[^>]*aria-label="Admin"/)
  })
})

describe('AdminNavList tabs fit a phone without sideways scroll', () => {
  const html = renderToStaticMarkup(AdminNavList({ current: 'usuarios', variant: 'tabs' }))
  it('clips horizontal overflow on the bar', () => {
    expect(html).toMatch(/overflow-x-hidden/)
  })
  it('shares width with flex-1 instead of a 7-column grid of fixed w-11 pills', () => {
    expect(html).toMatch(/flex-1/)
    expect(html).not.toMatch(/\bgrid-cols-7\b/)
    expect(html).not.toMatch(/(^|[\s"'])w-11([\s"']|$)/)
  })
  it('shortens the long section names on the bar', () => {
    expect(html).toContain('Plus')
    expect(html).toContain('Notas')
    expect(html).not.toMatch(/>Suscripciones</)
    expect(html).not.toMatch(/>Novedades</)
  })
})

describe('admin layout keeps the phone chrome from overflowing', () => {
  const src = readFileSync(join(process.cwd(), 'src/app/(admin)/admin/layout.tsx'), 'utf8')
  it('clips horizontal overflow on the panel root', () => {
    expect(src).toMatch(/overflow-x-hidden/)
  })
  it('wraps the mobile header and the page in one main column', () => {
    expect(src).toMatch(/flex min-w-0 flex-col/)
  })
})

describe('AdminNavList without a match', () => {
  it('marks nothing', () => {
    const html = renderToStaticMarkup(AdminNavList({ current: null, variant: 'sidebar' }))
    expect(html).not.toContain('aria-current')
  })
})

describe('adminSectionFor', () => {
  it('maps each section root', () => {
    expect(adminSectionFor('/admin')).toBe('resumen')
    expect(adminSectionFor('/admin/')).toBe('resumen')
    expect(adminSectionFor('/admin/usuarios')).toBe('usuarios')
    expect(adminSectionFor('/admin/suscripciones')).toBe('suscripciones')
    expect(adminSectionFor('/admin/reportes')).toBe('reportes')
    expect(adminSectionFor('/admin/errores')).toBe('errores')
    expect(adminSectionFor('/admin/novedades')).toBe('novedades')
    expect(adminSectionFor('/admin/ajustes')).toBe('ajustes')
  })
  it('keeps the section lit on nested pages', () => {
    expect(adminSectionFor('/admin/usuarios/33333333-3333-4333-8333-333333333333')).toBe('usuarios')
  })
  it('does not match lookalike prefixes or other paths', () => {
    expect(adminSectionFor('/admin/usuariosx')).toBeNull()
    expect(adminSectionFor('/adminx')).toBeNull()
    expect(adminSectionFor('/')).toBeNull()
    expect(adminSectionFor(null)).toBeNull()
  })
})
