import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { ExportDataRow } from '@/app/(app)/perfil/ajustes/ExportDataRow'
import { ListRow } from '@/components/ui/ListRow'

describe('ListRow download', () => {
  it('is a plain download link (no client navigation or prefetch to an API route)', () => {
    const html = renderToStaticMarkup(createElement(ListRow, { href: '/api/x', download: true, label: 'Bajar' }))
    expect(html).toMatch(/^<a [^>]*href="\/api\/x"[^>]*download=""/)
  })
})

describe('ExportDataRow', () => {
  it('downloads the free check-in CSV', () => {
    const html = renderToStaticMarkup(createElement(ExportDataRow))
    expect(html).toContain('href="/api/export/checkins"')
    expect(html).toContain('download=""')
    expect(html).toContain('Exportar mis datos (CSV)')
  })
})
