import { describe, expect, it } from 'vitest'
import { notificationView } from '@/lib/notification-copy'

const G = '11111111-1111-4111-8111-111111111111'

describe('notificationView: group_reto_added', () => {
  it('tells a member a reto was added, and a bound member the fine sentence', () => {
    expect(notificationView('group_reto_added', { group_id: G, reto_name: 'Leer', fine_applies: false })).toEqual({
      title: 'Tu grupo: se añadió Leer',
      body: 'Elige un hábito para ese reto.',
      url: `/grupos/${G}`,
    })
    expect(notificationView('group_reto_added', { group_id: G, group_name: 'Gym', reto_name: 'Leer', fine_applies: true })).toEqual({
      title: 'Gym: se añadió Leer',
      body: 'La multa ahora pide todos los retos. Puedes dejar la multa desde el próximo lunes.',
      url: `/grupos/${G}`,
    })
  })
})

describe('notificationView: group_week_closed', () => {
  const base = { group_id: G, group_name: 'Gym', week_start: '2026-11-16', members_complied: 6, members_counted: 10 }

  it('tells a member who complied', () => {
    expect(notificationView('group_week_closed', { ...base, complied: true })).toEqual({
      title: 'Gym: cerró la semana',
      body: 'Cumpliste. Cumplieron 6 de 10.',
      url: `/grupos/${G}`,
    })
  })

  it('tells a member who did not', () => {
    expect(notificationView('group_week_closed', { ...base, complied: false })).toEqual({
      title: 'Gym: cerró la semana',
      body: 'Esta vez no llegaste. Cumplieron 6 de 10.',
      url: `/grupos/${G}`,
    })
  })

  it('degrades without counts or name', () => {
    expect(notificationView('group_week_closed', { group_id: G, complied: true })).toEqual({
      title: 'Cerró la semana de tu grupo',
      body: 'Cumpliste.',
      url: `/grupos/${G}`,
    })
  })

  it('without a boolean `complied` it gives no verdict', () => {
    for (const complied of [undefined, null, 'yes', 1]) {
      const v = notificationView('group_week_closed', { ...base, complied })
      expect(v.body).toBe('Se cerró la semana en Gym. Cumplieron 6 de 10.')
      expect(v.body).not.toMatch(/no llegaste|Cumpliste/)
    }
    expect(notificationView('group_week_closed', { group_id: G }).body).toBe('Se cerró la semana en tu grupo.')
  })

  it('a missing or odd group id goes to the list, never into a path', () => {
    expect(notificationView('group_week_closed', {}).url).toBe('/grupos')
    expect(notificationView('group_week_closed', { group_id: '../../x' }).url).toBe('/grupos')
    expect(notificationView('group_week_closed', { group_id: 5 }).url).toBe('/grupos')
  })
})

describe('notificationView: group_member_joined', () => {
  it('names the person and the group', () => {
    expect(notificationView('group_member_joined', { group_id: G, group_name: 'Gym', user_id: 'u', display_name: 'Ana' })).toEqual({
      title: 'Ana se unió a Gym',
      body: 'Ya es parte del grupo.',
      url: `/grupos/${G}`,
    })
  })

  it('degrades without names', () => {
    expect(notificationView('group_member_joined', { group_id: G })).toEqual({
      title: 'Alguien se unió a tu grupo',
      body: 'Ya es parte del grupo.',
      url: `/grupos/${G}`,
    })
    expect(notificationView('group_member_joined', { group_id: G, display_name: 'Ana' }).title).toBe('Ana se unió a tu grupo')
  })

  it('never uses the forbidden words', () => {
    const all = JSON.stringify([
      notificationView('group_member_joined', { group_name: 'Gym', display_name: 'Ana' }),
      notificationView('group_week_closed', { group_name: 'Gym', complied: false, members_complied: 1, members_counted: 2 }),
    ])
    expect(all).not.toMatch(/apuesta|\bbet\b|pozo/i)
  })
})
