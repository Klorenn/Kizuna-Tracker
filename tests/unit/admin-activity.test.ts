import { describe, expect, it } from 'vitest'
import {
  CHECKIN_PAGE_SIZE,
  challengeHabitIds,
  checkinPage,
  checkinPhotoPaths,
  habitTotals,
  mapChallenges,
  mapCheckins,
  mapMemberships,
  memberCounts,
} from '@/lib/admin/activity'

const ME = 'u-me'
const RIVAL = 'u-rival'

describe('checkinPage', () => {
  it('defaults to 1 and clamps', () => {
    expect(checkinPage(undefined)).toBe(1)
    expect(checkinPage('3')).toBe(3)
    expect(checkinPage(['2'])).toBe(2)
    expect(checkinPage('0')).toBe(1)
    expect(checkinPage('abc')).toBe(1)
    expect(checkinPage('999')).toBe(50)
  })
  it('pages 30 at a time', () => expect(CHECKIN_PAGE_SIZE).toBe(30))
})

describe('check-ins', () => {
  const checkins = [
    { id: 'c1', local_date: '2026-12-08', habit_id: 'h1', photo_path: 'me/a.jpg', rejected_at: null, reject_reason: null, habits: { name: 'Correr' } },
    { id: 'c2', local_date: '2026-12-07', habit_id: 'h2', photo_path: null, rejected_at: '2026-12-08T00:00:00Z', reject_reason: 'foto vieja', habits: null },
  ]
  const steps = [
    { habit_id: 'h1', local_date: '2026-12-08', photo_path: 'me/s1.jpg' },
    { habit_id: 'h1', local_date: '2026-12-08', photo_path: null },
    { habit_id: 'h9', local_date: '2026-12-08', photo_path: 'me/other.jpg' },
  ]

  it('collects unique photo paths of the listed check-ins and their steps', () => {
    expect(checkinPhotoPaths(checkins, steps)).toEqual(['me/a.jpg', 'me/s1.jpg'])
  })

  it('maps rows with signed urls, habit name and rejection', () => {
    const signed = { 'me/a.jpg': 'https://signed/a', 'me/s1.jpg': 'https://signed/s1' }
    expect(mapCheckins(checkins, steps, signed)).toEqual([
      { id: 'c1', date: '2026-12-08', habitName: 'Correr', photo: 'https://signed/a', steps: ['https://signed/s1'], rejected: false, rejectReason: null, hasPhoto: true },
      { id: 'c2', date: '2026-12-07', habitName: 'Hábito eliminado', photo: null, steps: [], rejected: true, rejectReason: 'foto vieja', hasPhoto: false },
    ])
  })

  it('leaves out photos that could not be signed', () => {
    expect(mapCheckins(checkins, steps, {})[0]).toMatchObject({ photo: null, steps: [], hasPhoto: true })
  })
})

describe('habitTotals', () => {
  it('sorts by check-ins, most first, and flags archived', () => {
    expect(
      habitTotals([
        { id: 'a', name: 'Leer', archived_at: null, checkins: [{ count: 2 }] },
        { id: 'b', name: 'Correr', archived_at: '2026-01-01', checkins: [{ count: 9 }] },
        { id: 'c', name: 'Agua', archived_at: null, checkins: null },
      ]),
    ).toEqual([
      { id: 'b', name: 'Correr', count: 9, archived: true },
      { id: 'a', name: 'Leer', count: 2, archived: false },
      { id: 'c', name: 'Agua', count: 0, archived: false },
    ])
  })
})

describe('challenges', () => {
  const row = {
    id: 'ch1',
    creator_id: ME,
    rival_id: RIVAL,
    status: 'active',
    created_at: '2026-11-01T00:00:00Z',
    starts_on: '2026-11-02',
    weeks: 4,
    fine_amount: 5000,
    stake_note: null,
    settled_at: null,
    cancelled_at: null,
    creator_habit_id: 'h1',
    rival_habit_id: 'h2',
    challenge_items: [
      { creator_habit_id: 'h1', rival_habit_id: 'h2', status: 'active' },
      { creator_habit_id: 'h3', rival_habit_id: null, status: 'proposed' },
      { creator_habit_id: 'h4', rival_habit_id: 'h5', status: 'declined' },
    ],
  }
  const names = new Map([
    ['h1', 'Correr'],
    ['h2', 'Nadar'],
    ['h3', 'Leer'],
    ['h4', 'X'],
    ['h5', 'Y'],
  ])

  it('lists every habit id involved', () => {
    expect(challengeHabitIds([row]).sort()).toEqual(['h1', 'h2', 'h3', 'h4', 'h5'])
  })

  it('maps from the creator side with debts', () => {
    const debts = [
      { challenge_id: 'ch1', creditor_id: RIVAL, debtor_id: ME, amount: 5000, paid_at: null },
      { challenge_id: 'ch1', creditor_id: RIVAL, debtor_id: ME, amount: 5000, paid_at: '2026-12-01' },
      { challenge_id: 'ch1', creditor_id: ME, debtor_id: RIVAL, amount: 2000, paid_at: null },
      { challenge_id: 'other', creditor_id: ME, debtor_id: RIVAL, amount: 9999, paid_at: null },
    ]
    expect(mapChallenges([row], ME, names, debts)).toEqual([
      {
        id: 'ch1',
        role: 'creador',
        rivalId: RIVAL,
        myHabits: ['Correr', 'Leer'],
        rivalHabits: ['Nadar'],
        status: 'active',
        statusLabel: 'En curso',
        tone: 'accent',
        startsOn: '2026-11-02',
        endsOn: '2026-11-29',
        createdAt: '2026-11-01T00:00:00Z',
        stakeLabel: 'Multa',
        stake: '$5.000',
        owes: 5000,
        owed: 2000,
      },
    ])
  })

  it('maps from the rival side and handles missing names, notes and dates', () => {
    const r = { ...row, status: 'finished', starts_on: null, fine_amount: 0, stake_note: 'una cena', challenge_items: [] }
    expect(mapChallenges([r], RIVAL, new Map(), [])[0]).toMatchObject({
      role: 'rival',
      rivalId: ME,
      myHabits: ['Hábito eliminado'],
      rivalHabits: ['Hábito eliminado'],
      statusLabel: 'Terminado',
      tone: 'neutral',
      startsOn: null,
      endsOn: null,
      stakeLabel: 'Si no cumples',
      stake: 'una cena',
      owes: 0,
      owed: 0,
    })
  })

  it('labels other statuses, unknown as stored', () => {
    const label = (status: string) => mapChallenges([{ ...row, status }], ME, names, [])[0].statusLabel
    expect(label('proposed')).toBe('Propuesto')
    expect(label('declined')).toBe('Rechazado')
    expect(label('cancelled')).toBe('Cancelado')
    expect(label('raro')).toBe('raro')
  })

  it('says Multa: ninguna when there is no fine or note (no repeated word)', () => {
    expect(mapChallenges([{ ...row, fine_amount: 0 }], ME, names, [])[0]).toMatchObject({ stakeLabel: 'Multa', stake: 'ninguna' })
  })

  it('never repeats the label word in the value', () => {
    for (const r of [row, { ...row, fine_amount: 0 }, { ...row, fine_amount: 0, stake_note: 'una cena' }]) {
      const c = mapChallenges([r], ME, names, [])[0]
      expect(c.stake.toLowerCase()).not.toContain(c.stakeLabel.toLowerCase())
    }
  })
})

describe('groups', () => {
  it('counts live members per group', () => {
    expect(memberCounts([{ group_id: 'g1' }, { group_id: 'g1' }, { group_id: 'g2' }])).toEqual(new Map([['g1', 2], ['g2', 1]]))
  })

  it('maps memberships with state, counts and linked habit', () => {
    const rows = [
      { id: 'm1', group_id: 'g1', is_live: true, joined_at: '2026-11-01T00:00:00Z', left_at: null, left_reason: null, role: 'admin', habit_id: 'h1', groups: { name: 'Corredores', archived_at: null } },
      { id: 'm2', group_id: 'g2', is_live: false, joined_at: '2026-10-01T00:00:00Z', left_at: '2026-10-20T00:00:00Z', left_reason: 'removed', role: 'member', habit_id: null, groups: { name: 'Lectores', archived_at: null } },
      { id: 'm3', group_id: 'g3', is_live: false, joined_at: '2026-09-01T00:00:00Z', left_at: null, left_reason: null, role: 'member', habit_id: 'h9', groups: null },
    ]
    const counts = new Map([['g1', 4]])
    expect(mapMemberships(rows, counts, new Map([['h1', 'Correr']]))).toEqual([
      { id: 'm1', groupId: 'g1', name: 'Corredores', members: 4, admin: true, live: true, stateLabel: 'Activo', tone: 'accent', joinedAt: '2026-11-01T00:00:00Z', leftAt: null, habitName: 'Correr' },
      { id: 'm2', groupId: 'g2', name: 'Lectores', members: 0, admin: false, live: false, stateLabel: 'Expulsado', tone: 'neutral', joinedAt: '2026-10-01T00:00:00Z', leftAt: '2026-10-20T00:00:00Z', habitName: null },
      { id: 'm3', groupId: 'g3', name: 'Grupo sin nombre', members: 0, admin: false, live: false, stateLabel: 'Grupo archivado', tone: 'neutral', joinedAt: '2026-09-01T00:00:00Z', leftAt: null, habitName: 'Hábito eliminado' },
    ])
  })

  it('labels voluntary leave and deleted accounts', () => {
    const base = { id: 'm', group_id: 'g', is_live: false, joined_at: 'x', left_at: 'y', role: 'member', habit_id: null, groups: { name: 'G', archived_at: null } }
    expect(mapMemberships([{ ...base, left_reason: 'left' }], new Map(), new Map())[0].stateLabel).toBe('Salió')
    expect(mapMemberships([{ ...base, left_reason: 'account_deleted' }], new Map(), new Map())[0].stateLabel).toBe('Cuenta eliminada')
  })
})
