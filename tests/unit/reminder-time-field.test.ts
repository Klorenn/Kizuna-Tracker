import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { ReminderTimeField } from '@/components/ReminderTimeField'

describe('ReminderTimeField', () => {
  it('an optional time input, explained', () => {
    const html = renderToStaticMarkup(createElement(ReminderTimeField, { value: null, onChange: () => {} }))
    expect(html).toContain('type="time"')
    expect(html).toContain('Recordatorio (opcional)')
    expect(html).toContain('value=""')
    expect(html).toContain('Sin hora, entra en tu recordatorio diario.')
    expect(html).not.toContain('Quitar recordatorio')
  })

  it('with a time: shows it and a way to remove it', () => {
    const html = renderToStaticMarkup(createElement(ReminderTimeField, { value: '07:30', onChange: () => {} }))
    expect(html).toContain('value="07:30"')
    expect(html).toContain('aria-label="Quitar recordatorio"')
    expect(html).toContain('Te avisamos a esa hora si aún no lo marcas.')
  })
})
