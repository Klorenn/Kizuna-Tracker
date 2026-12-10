import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { overviewCellClass } from '@/components/calendar/MonthOverviewGrid'

const cell = (over: Partial<Parameters<typeof overviewCellClass>[0]> = {}) => ({
  date: '2026-10-01',
  inMonth: true,
  future: false,
  beforeStart: false,
  level: 0 as const,
  ...over,
})

describe('overviewCellClass', () => {
  it('a day before the habit existed is hatched, never an outline like a future day', () => {
    const before = overviewCellClass(cell({ beforeStart: true }), 'single')
    const future = overviewCellClass(cell({ future: true }), 'single')
    expect(before).toContain('cell-hatch')
    expect(before).not.toMatch(/border|ring/)
    expect(future).toMatch(/ring/)
    expect(before).not.toBe(future)
  })

  it('and it does not read as a missed (grey) day either', () => {
    expect(overviewCellClass(cell({ beforeStart: true }), 'all')).not.toContain('bg-line')
    expect(overviewCellClass(cell(), 'single')).toBe('bg-line')
  })

  it('the hatch is defined for both themes from tokens', () => {
    const css = readFileSync(join(process.cwd(), 'src/app/globals.css'), 'utf8')
    expect(css).toMatch(/\.cell-hatch\s*\{[^}]*repeating-linear-gradient\([^)]*var\(--color-/)
  })
})
