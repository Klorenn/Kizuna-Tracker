import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { MonthOverviewGrid } from '@/components/calendar/MonthOverviewGrid'
import { monthOverview } from '@/lib/calendar-days'

describe('MonthOverviewGrid', () => {
  it('draws days before the habit existed as not applicable, distinct from missed days', () => {
    const overview = monthOverview('2026-10', {}, [{ since: '2026-10-10' }], '2026-10-20')
    const html = renderToStaticMarkup(
      createElement(MonthOverviewGrid, { items: [{ overview, href: '/resumen', selected: false }], mode: 'all' }),
    )
    // 9 pre-creation days (1..9) hatched, 11 missed days (10..20) solid grey
    expect(html.match(/rounded-\[3px\] cell-hatch"/g)).toHaveLength(9)
    expect(html).not.toContain('border-dashed')
    expect(html.match(/rounded-\[3px\] bg-line"/g)).toHaveLength(11)
  })
})
