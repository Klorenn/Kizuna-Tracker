import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { AdminNavList } from '@/components/admin/AdminNav'
import { CheckinChart } from '@/components/admin/summary'
import { adminSectionFor } from '@/lib/admin/nav'

const HREFS = ['/admin"', '/admin/usuarios"', '/admin/suscripciones"', '/admin/reportes"', '/admin/errores"', '/admin/novedades"', '/admin/ajustes"']

describe('AdminNavList sidebar', () => {
  const html = renderToStaticMarkup(AdminNavList({ current: 'usuarios', variant: 'sidebar' }))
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

describe('AdminNavList tabs fit a phone', () => {
  const html = renderToStaticMarkup(AdminNavList({ current: 'usuarios', variant: 'tabs' }))
  it('is a labelled nav landmark and marks only the current section', () => {
    expect(html).toMatch(/^<nav[^>]*aria-label="Admin"/)
    expect(html.match(/aria-current="page"/g)).toHaveLength(1)
    expect(html).toMatch(/href="\/admin\/usuarios"/)
  })
  it('clips horizontal overflow and shares width, without a 7-column grid', () => {
    expect(html).toMatch(/overflow-x-hidden/)
    expect(html).toMatch(/flex-1/)
    expect(html).not.toMatch(/\bgrid-cols-7\b/)
    expect(html).not.toMatch(/(^|[\s"'])w-11([\s"']|$)/)
  })
  it('shows how many reports and errors are waiting', () => {
    const html = renderToStaticMarkup(AdminNavList({ current: 'resumen', variant: 'tabs', attention: { reportes: 2, errores: 120 } }))
    expect(html).toContain('Reportes, 2 por ver')
    expect(html).toContain('Errores, 120 por ver')
    expect(html).toContain('>2<')
    expect(html).toContain('>99+<')
    expect(html).not.toContain('Usuarios, ')
  })
  it('keeps four sections on the bar and parks the rest behind Más', () => {
    expect(html).toContain('Resumen')
    expect(html).toContain('Usuarios')
    expect(html).toContain('Reportes')
    expect(html).toContain('Errores')
    expect(html).toContain('Más')
    expect(html).not.toContain('Plus')
    expect(html).not.toContain('Notas')
    expect(html).not.toContain('Suscripciones')
    expect(html).not.toContain('Novedades')
    expect(html).not.toContain('href="/admin/ajustes"')
  })
})

describe('CheckinChart on a phone', () => {
  it('gives each day room and scrolls sideways instead of crushing the numbers', () => {
    const html = renderToStaticMarkup(
      CheckinChart({
        days: [
          { date: '2026-12-17', count: 4 },
          { date: '2026-12-18', count: 12 },
        ],
      }),
    )
    expect(html).toContain('overflow-x-auto')
    expect(html).toContain('min-w-9')
    expect(html).toContain('>12<')
    expect(html).not.toContain('truncate')
  })
})

describe('admin layout keeps the phone chrome from overflowing', () => {
  const src = readFileSync(join(process.cwd(), 'src/app/(admin)/admin/layout.tsx'), 'utf8')
  it('clips horizontal overflow on the panel root without creating a scroll container', () => {
    expect(src).toMatch(/overflow-x-clip/)
    expect(src).not.toMatch(/overflow-x-hidden/)
  })
  it('keeps the desktop rail in view while the main column scrolls', () => {
    expect(src).toMatch(/data-admin-shell/)
    expect(src).toMatch(/lg:fixed/)
    expect(src).toMatch(/lg:h-dvh/)
    expect(src).toMatch(/lg:overflow-hidden/)
    expect(src).toMatch(/lg:overflow-y-auto/)
  })
  it('wraps the mobile header and the page in one main column', () => {
    expect(src).toMatch(/flex min-h-0 min-w-0 flex-col/)
  })
  it('leaves room under the page so the last card clears the phone bar', () => {
    expect(src).toMatch(/pb-\[calc\(5\.5rem\+env\(safe-area-inset-bottom\)\)\]/)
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
