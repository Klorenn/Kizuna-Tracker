import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: vi.fn(), refresh: vi.fn() }),
}))

vi.mock('@/app/(app)/retos/actions', () => ({
  addChallengeItem: vi.fn(),
  proposeChallenge: vi.fn(),
}))

import { ChallengeForm } from '@/components/ChallengeForm'
import type { OpenTerms } from '@/lib/challenge-form'

const terms = (over: Partial<OpenTerms> = {}): OpenTerms => ({
  id: 'c1',
  status: 'active',
  frequency: { type: 'weekly', target: 3 },
  weeks: 4,
  fineAmount: 2500,
  stakeNote: null,
  startsOn: '2026-11-30',
  timezone: 'America/Santiago',
  canAdd: true,
  ...over,
})

const friends = [{ id: 'ana', name: 'Ana López', username: 'ana' }]
const habits = [{ id: 'h1', name: 'Gym', icon: 'target', requiresPhoto: false }]

describe('ChallengeForm', () => {
  it('lists friends as rows and stays on Nuevo reto when that friend already has a challenge', () => {
    const html = renderToStaticMarkup(
      createElement(ChallengeForm, {
        friends,
        habits,
        initialHabitId: null,
        habitLocked: false,
        initialRivalId: 'ana',
        openTerms: { ana: terms() },
        initialMode: 'new',
      }),
    )
    expect(html).toContain('Nuevo reto')
    expect(html).toContain('Sub-reto')
    expect(html).toContain('Ana López')
    expect(html).toContain('@ana')
    expect(html).toContain('Ya tienes un reto con @ana')
    expect(html).toContain('Ver reto')
    expect(html).toContain('href="/retos/nuevo?reto=c1"')
    expect(html).toContain('Agregar sub-reto')
    expect(html).not.toContain('Elige un hábito')
    expect(html).not.toContain('id="habit"')
    expect(html).not.toContain('Frecuencia')
    expect(html).not.toContain('Si no cumples')
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*type="submit"|<button[^>]*type="submit"[^>]*disabled=""/)
  })

  it('keeps the full form when the chosen friend has no open challenge', () => {
    const html = renderToStaticMarkup(
      createElement(ChallengeForm, {
        friends,
        habits,
        initialHabitId: null,
        habitLocked: false,
        initialRivalId: 'ana',
        openTerms: {},
        initialMode: 'new',
      }),
    )
    expect(html).not.toContain('Ya tienes un reto')
    expect(html).toContain('id="habit"')
    expect(html).toContain('Elige un hábito')
    expect(html).toContain('Ejercicio')
    expect(html).toContain('Comida')
    expect(html).toContain('Favor')
    expect(html).toContain('Sin multa')
    expect(html).toContain('Enviar reto')
  })

  it('?reto= opens Sub-reto and reveals the habit and the inherited terms', () => {
    const html = renderToStaticMarkup(
      createElement(ChallengeForm, {
        friends,
        habits,
        initialHabitId: null,
        habitLocked: false,
        initialRivalId: null,
        openTerms: { ana: terms({ title: 'Leer · Ana' }) },
        initialMode: 'sub',
        initialChallengeId: 'c1',
      }),
    )
    expect(html).toContain('Agregar sub-reto')
    expect(html).toContain('Leer · Ana')
    expect(html).toContain('@ana')
    expect(html).toContain('Ana elige el suyo si acepta.')
    expect(html).not.toContain('Leer elige')
    expect(html).toContain('Elige un hábito')
    expect(html).toContain('3 por semana')
    expect(html).toContain('$2.500')
    expect(html).not.toContain('Enviar reto')
  })

  it('does not offer a habit that is already in the challenge', () => {
    const html = renderToStaticMarkup(
      createElement(ChallengeForm, {
        friends,
        habits: [
          { id: 'leer', name: 'Leer', icon: 'book', requiresPhoto: false },
          { id: 'gym', name: 'Gimnasio', icon: 'barbell', requiresPhoto: true },
        ],
        initialHabitId: null,
        habitLocked: false,
        initialRivalId: null,
        openTerms: { ana: terms({ title: 'Leer · Ana', takenHabitIds: ['leer'] }) },
        initialMode: 'sub',
        initialChallengeId: 'c1',
      }),
    )
    expect(html).toContain('Gimnasio')
    expect(html).not.toContain('value="leer"')
    expect(html).toContain('foto en vivo')
  })
})
