import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { FIRST_RUN_DISMISSED_KEY, firstRunSteps, showFirstRun } from '@/lib/first-run'

describe('firstRunSteps', () => {
  it('three steps in order, each checked from real data, with where to do it', () => {
    expect(firstRunSteps({ hasHabit: true, hasFriend: false, hasPush: false })).toEqual([
      { key: 'habit', label: 'Crea tu primer hábito', href: '/habitos/nuevo', done: true },
      { key: 'friend', label: 'Agrega un amigo', href: '/amigos', done: false },
      { key: 'push', label: 'Activa las notificaciones', href: '/perfil/ajustes#ajustes-notificaciones', done: false },
    ])
  })
})

describe('showFirstRun', () => {
  const some = firstRunSteps({ hasHabit: true, hasFriend: false, hasPush: false })
  const all = firstRunSteps({ hasHabit: true, hasFriend: true, hasPush: true })
  it('shows while something is left and it was not dismissed', () => {
    expect(showFirstRun(some, null)).toBe(true)
  })
  it('hides once every step is done', () => {
    expect(showFirstRun(all, null)).toBe(false)
  })
  it('hides for good once dismissed', () => {
    expect(showFirstRun(some, '1')).toBe(false)
  })
  it('has a stable storage key', () => {
    expect(FIRST_RUN_DISMISSED_KEY).toBe('kizuna:first-run-dismissed')
  })
})

describe('FirstRunCard', async () => {
  const { FirstRunCard } = await import('@/components/FirstRunCard')
  it('renders nothing on the server (localStorage decides after mount, so no flash for people who dismissed it)', () => {
    const html = renderToStaticMarkup(
      createElement(FirstRunCard, { steps: firstRunSteps({ hasHabit: false, hasFriend: false, hasPush: false }) }),
    )
    expect(html).toBe('')
  })
})
