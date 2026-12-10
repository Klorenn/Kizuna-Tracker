import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { ConfirmSubmit } from '@/components/admin/ConfirmSubmit'
import { confirmStep } from '@/lib/admin/confirm'

const props = {
  trigger: 'Revocar',
  question: '¿Quitarle Plus a @pau?',
  confirmLabel: 'Sí, revocar',
}

describe('confirmStep', () => {
  it('opens on the first click and focuses the confirm button', () => {
    expect(confirmStep({ open: false, focus: null }, 'open')).toEqual({ open: true, focus: 'confirm' })
  })
  it('Cancelar and Escape collapse and return focus to the trigger', () => {
    expect(confirmStep({ open: true, focus: 'confirm' }, 'cancel')).toEqual({ open: false, focus: 'trigger' })
    expect(confirmStep({ open: true, focus: 'confirm' }, 'escape')).toEqual({ open: false, focus: 'trigger' })
  })
  it('Escape while closed does nothing', () => {
    const s = { open: false, focus: null }
    expect(confirmStep(s, 'escape')).toBe(s)
  })
})

describe('ConfirmSubmit markup', () => {
  it('first step: only the trigger, never sends confirm', () => {
    const html = renderToStaticMarkup(createElement(ConfirmSubmit, props))
    expect(html).toContain('Revocar')
    expect(html).toContain('aria-expanded="false"')
    expect(html).toContain('type="button"')
    expect(html).not.toContain('name="confirm"')
    expect(html).not.toContain('type="submit"')
    expect(html).toContain('aria-live="polite"')
  })
  it('second step: question, hidden confirm=on, submit and Cancelar', () => {
    const html = renderToStaticMarkup(createElement(ConfirmSubmit, { ...props, detail: 'Se borran sus check-ins.', initialOpen: true }))
    expect(html).toContain('¿Quitarle Plus a @pau?')
    expect(html).toContain('Se borran sus check-ins.')
    expect(html).toMatch(/<input type="hidden" name="confirm" value="on"\/>/)
    expect(html).toMatch(/<button type="submit"[^>]*>Sí, revocar<\/button>/)
    expect(html).toContain('Cancelar')
    expect(html).not.toContain('aria-expanded="false"')
  })
})

describe('ConfirmSubmit is a pure client component', () => {
  const src = readFileSync(join(process.cwd(), 'src/components/admin/ConfirmSubmit.tsx'), 'utf8')
  it('is marked use client', () => expect(src.trimStart().startsWith('"use client"')).toBe(true))
  it('imports nothing server-only', () => {
    const imports = [...src.matchAll(/from\s+["']([^"']+)["']/g)].map((m) => m[1])
    for (const i of imports) {
      expect(i).not.toMatch(/server-only|next\/headers|@\/lib\/supabase|@\/app\/|require-admin|next\/cache/)
    }
  })
})
