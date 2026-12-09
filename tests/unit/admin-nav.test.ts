import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { AdminNav } from '@/components/admin/AdminNav'

describe('AdminNav', () => {
  const html = renderToStaticMarkup(AdminNav({ current: 'usuarios' }))
  it('lists the five sections in order', () => {
    const hrefs = ['/admin"', '/admin/usuarios"', '/admin/suscripciones"', '/admin/reportes"', '/admin/errores"']
    const idx = hrefs.map((h) => html.indexOf(`href="${h}`))
    expect(idx.every((i) => i >= 0)).toBe(true)
    expect([...idx].sort((a, b) => a - b)).toEqual(idx)
  })
  it('marks only the current one', () => {
    expect(html.match(/aria-current="page"/g)).toHaveLength(1)
    expect(html).toMatch(/<a[^>]*href="\/admin\/usuarios"[^>]*aria-current="page"|<a[^>]*aria-current="page"[^>]*href="\/admin\/usuarios"/)
  })
})
