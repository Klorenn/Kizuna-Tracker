import { describe, expect, it } from 'vitest'
import { friendRequestNotice, notificationView } from '@/lib/notification-copy'

describe('notificationView', () => {
  it('new_debt is neutral: no amount on the lock screen', () => {
    const v = notificationView('new_debt', { amount: 4500 })
    expect(v.title).toBe('Tienes una nueva multa registrada')
    expect(JSON.stringify(v)).not.toMatch(/\d/)
    expect(v.url).toBe('/deudas')
  })

  it('challenge_proposed names money, a consequence, or no stake', () => {
    expect(notificationView('challenge_proposed', { from_name: 'Ana', habit_name: 'Gym', fine_amount: 2500 }).body).toBe(
      'Gym · multa $2.500',
    )
    expect(
      notificationView('challenge_proposed', { from_name: 'Ana', habit_name: 'Gym', fine_amount: 0, stake_note: '10 flexiones' }).body,
    ).toBe('Gym · 10 flexiones')
    expect(notificationView('challenge_proposed', { from_name: 'Ana', habit_name: 'Gym', fine_amount: 0 }).body).toBe(
      'Gym · sin multa',
    )
  })

  it('challenge_item_proposed names the proposer and the habit, links to the challenge', () => {
    const v = notificationView('challenge_item_proposed', { challenge_id: 'c1', from_name: 'Ana', habit_name: 'Agua', target: 3 })
    expect(v.title).toBe('Ana suma un sub-reto')
    expect(v.body).toBe('Agua · 3 por semana')
    expect(v.url).toBe('/retos/c1')
  })

  it('challenge_item_proposed has safe fallbacks', () => {
    const v = notificationView('challenge_item_proposed', {})
    expect(v.title).toBe('Te proponen un sub-reto')
    expect(v.body).toBe('Revisa el reto y responde.')
    expect(v.url).toBe('/retos')
  })

  it('challenge_item_accepted and challenge_item_declined', () => {
    const a = notificationView('challenge_item_accepted', { challenge_id: 'c1', from_name: 'Beto', habit_name: 'Agua' })
    expect(a.title).toBe('Beto aceptó el sub-reto')
    expect(a.body).toBe('Agua')
    expect(a.url).toBe('/retos/c1')
    const d = notificationView('challenge_item_declined', { challenge_id: 'c1', from_name: 'Beto', habit_name: 'Agua' })
    expect(d.title).toBe('Beto rechazó el sub-reto')
    expect(d.body).toBe('Agua')
    expect(d.url).toBe('/retos/c1')
    expect(notificationView('challenge_item_accepted', {}).title).toBe('Aceptaron tu sub-reto')
    expect(notificationView('challenge_item_declined', {}).title).toBe('Rechazaron tu sub-reto')
  })
})

describe('checkin_reaction', () => {
  it('"X reaccionó 🔥 a tu Leer", opens Amigos', () => {
    const v = notificationView('checkin_reaction', { from_name: 'Ana', emoji: '🔥', habit_name: 'Leer', from_username: 'ana' })
    expect(v.title).toBe('Ana reaccionó 🔥 a tu Leer')
    expect(v.body).toBe('@ana')
    expect(v.url).toBe('/amigos')
  })

  it('never prints an emoji outside the fixed set and survives a bare payload', () => {
    expect(notificationView('checkin_reaction', { from_name: 'Ana', emoji: '<b>', habit_name: 'Leer' }).title).toBe(
      'Ana reaccionó a tu Leer',
    )
    expect(notificationView('checkin_reaction', {}).title).toBe('Alguien reaccionó a tu hábito')
  })
})

describe('friend_request', () => {
  it('opens Amigos on the requests, not the prefetched tab copy', () => {
    const v = notificationView('friend_request', { from_name: 'Ana', from_username: 'ana' })
    expect(v.title).toBe('Ana quiere ser tu amigo')
    expect(v.body).toBe('@ana')
    expect(v.url).toBe('/amigos?solicitudes=1')
    expect(notificationView('friend_request', {}).url).toBe('/amigos?solicitudes=1')
  })

  it('says when the request is already accepted or gone, so Amigos is not a dead end', () => {
    const payload = { from_name: 'Ana', from_username: 'ana' }
    expect(friendRequestNotice(payload, 'accepted')).toEqual({
      title: 'Ya son amigos con Ana',
      body: '@ana',
      url: '/@ana',
    })
    expect(friendRequestNotice(payload, 'gone').body).toBe('No hay nada que aceptar o rechazar.')
    expect(friendRequestNotice(payload, 'pending').url).toBe('/amigos?solicitudes=1')
  })
})

describe('nudge', () => {
  it('"X te dio un empujón: aún te falta Gimnasio hoy", opens Hoy', () => {
    const v = notificationView('nudge', { from_name: 'Ana', habit_name: 'Gimnasio' })
    expect(v.title).toBe('Ana te dio un empujón: aún te falta Gimnasio hoy')
    expect(v.body).toBe('Márcalo cuando lo hagas.')
    expect(v.url).toBe('/')
    expect(notificationView('nudge', {}).title).toBe('Alguien te dio un empujón: aún te falta un hábito hoy')
  })
})

describe('habit_reminder', () => {
  it('"Te falta Leer hoy", opens Hoy', () => {
    const v = notificationView('habit_reminder', { habit_name: 'Leer', habit_id: 'h1' })
    expect(v.title).toBe('Te falta Leer hoy')
    expect(v.body).toBe('Márcalo antes de que termine el día.')
    expect(v.url).toBe('/')
    expect(notificationView('habit_reminder', {}).title).toBe('Aún te falta un hábito hoy')
  })

  it('groups the habits due together', () => {
    expect(notificationView('habit_reminder', { habit_names: ['Leer'] }).title).toBe('Te falta Leer hoy')
    expect(notificationView('habit_reminder', { habit_names: ['Leer', 'Agua'] }).title).toBe('Te faltan Leer y Agua hoy')
    expect(notificationView('habit_reminder', { habit_names: ['Leer', 'Agua', 'Correr'] }).title).toBe('Te faltan 3 hábitos hoy')
    expect(notificationView('habit_reminder', { habit_names: [1, null] }).title).toBe('Aún te falta un hábito hoy')
  })
})
