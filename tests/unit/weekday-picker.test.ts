import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { toggleWeekday } from '@/domain/weekdays'
import { WeekdayPicker } from '@/components/WeekdayPicker'
import { FreezeCard } from '@/components/FreezeCard'

describe('toggleWeekday', () => {
  it('adds and removes, kept sorted', () => {
    expect(toggleWeekday([1, 5], 3)).toEqual([1, 3, 5])
    expect(toggleWeekday([1, 3, 5], 3)).toEqual([1, 5])
  })
  it('never leaves zero days', () => {
    expect(toggleWeekday([2], 2)).toEqual([2])
  })
})

describe('WeekdayPicker', () => {
  const html = renderToStaticMarkup(createElement(WeekdayPicker, { value: [1, 3, 5], onChange: () => {} }))
  it('is a labelled group of seven toggle buttons, Monday first', () => {
    expect(html).toContain('role="group"')
    expect(html).toContain('aria-label="Días de la semana"')
    expect(html.match(/aria-pressed=/g)).toHaveLength(7)
    expect(html.match(/>([LMXJVSD])</g)?.map((m) => m[1]).join('')).toBe('LMXJVSD')
  })
  it('says which days are on, with full names', () => {
    expect(html).toMatch(/aria-label="lunes"[^>]*aria-pressed="true"|aria-pressed="true"[^>]*aria-label="lunes"/)
    expect(html).toMatch(/aria-label="martes"[^>]*aria-pressed="false"|aria-pressed="false"[^>]*aria-label="martes"/)
  })
  it('the buttons are 44px targets', () => {
    expect(html).toContain('size-11')
  })
})

describe('FreezeCard', () => {
  it('shows what is left and the explainer', () => {
    const html = renderToStaticMarkup(createElement(FreezeCard, { left: 1, allowance: 3, plus: true }))
    expect(html).toContain('Te queda 1 protector este mes')
    expect(html).toContain('No cuenta en retos ni grupos')
    expect(html).not.toContain('Con Plus')
  })
  it('free users see the Plus line (the ColorRow pattern: the Android app sells it)', () => {
    const html = renderToStaticMarkup(createElement(FreezeCard, { left: 0, allowance: 1, plus: false }))
    expect(html).toContain('No te quedan protectores este mes')
    expect(html).toContain('Con Plus tienes 3 al mes')
  })
})
