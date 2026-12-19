import { describe, expect, it } from 'vitest'
import {
  canDeleteChallenge,
  canEditChallenge,
  minEditableWeeks,
  stakeCategoryFromStored,
  STAKE_NOTE_PRESET,
  stakeFromCategory,
  termsFromExisting,
  termsSummary,
  openTermsByRival,
  subRetoHabitId,
  subRetoTitle,
  takenHabitIds,
  parseRetoParam,
  resolveAddMode,
  parseNewChallengeParams,
  parseRivalParam,
  validateAddItemInput,
  validateChallengeInput,
} from '@/lib/challenge-form'

const base = {
  rivalId: 'r',
  habitId: 'h',
  frequency: { type: 'weekly', target: 4 } as const,
  weeks: 4,
  fineAmount: 4500,
}

describe('validateChallengeInput', () => {
  it('accepts a valid challenge', () => {
    expect(validateChallengeInput(base)).toEqual({ ok: true })
  })

  it('rejects invalid fines', () => {
    for (const fineAmount of [-1, 1.5, 10_000_001]) {
      expect(validateChallengeInput({ ...base, fineAmount }).ok).toBe(false)
    }
  })

  it('accepts a challenge with no money and no consequence', () => {
    expect(validateChallengeInput({ ...base, fineAmount: 0, stake: 'none' })).toEqual({ ok: true })
  })

  it('accepts a written consequence instead of money', () => {
    expect(validateChallengeInput({ ...base, fineAmount: 0, stake: 'custom', stakeNote: '  10 flexiones  ' })).toEqual({
      ok: true,
    })
  })

  it('rejects a consequence that is empty, too long, or combined with money', () => {
    expect(validateChallengeInput({ ...base, fineAmount: 0, stake: 'custom', stakeNote: '   ' }).ok).toBe(false)
    expect(
      validateChallengeInput({ ...base, fineAmount: 0, stake: 'custom', stakeNote: 'x'.repeat(81) }).ok,
    ).toBe(false)
    expect(validateChallengeInput({ ...base, fineAmount: 2500, stakeNote: '10 flexiones' }).ok).toBe(false)
    expect(validateChallengeInput({ ...base, fineAmount: 0, stake: 'money' }).ok).toBe(false)
  })

  it('rejects weeks outside 1..52', () => {
    for (const weeks of [0, 53, 1.5]) expect(validateChallengeInput({ ...base, weeks }).ok).toBe(false)
  })

  it('requires rival and habit', () => {
    expect(validateChallengeInput({ ...base, rivalId: '' }).ok).toBe(false)
    expect(validateChallengeInput({ ...base, habitId: '' }).ok).toBe(false)
  })

  it('rejects a weekly target outside 1..7', () => {
    for (const target of [0, 8]) {
      expect(validateChallengeInput({ ...base, frequency: { type: 'weekly', target } }).ok).toBe(false)
    }
    expect(validateChallengeInput({ ...base, frequency: { type: 'daily' } })).toEqual({ ok: true })
  })
})

describe('parseNewChallengeParams', () => {
  it('locks the habit when it comes in the URL', () => {
    expect(parseNewChallengeParams(new URLSearchParams('habito=abc'))).toEqual({
      habitId: 'abc',
      habitLocked: true,
    })
  })

  it('is open without a habit', () => {
    expect(parseNewChallengeParams(new URLSearchParams(''))).toEqual({ habitId: null, habitLocked: false })
  })
})

describe('parseRivalParam', () => {
  it('preselects a friend from ?amigo=<id> (uuid only)', () => {
    expect(parseRivalParam('a0000000-0000-0000-0000-00000000000b')).toBe('a0000000-0000-0000-0000-00000000000b')
  })
  it('ignores anything else', () => {
    expect(parseRivalParam(undefined)).toBeNull()
    expect(parseRivalParam('user_b')).toBeNull()
    expect(parseRivalParam(['a0000000-0000-0000-0000-00000000000b'])).toBeNull()
  })
})

const row = (over: Record<string, unknown> = {}) => ({
  id: 'c1',
  creator_id: 'me',
  rival_id: 'ana',
  status: 'active',
  frequency_type: 'weekly',
  target_per_week: 3,
  weeks: 6,
  fine_amount: 4500,
  starts_on: '2026-11-30',
  timezone: 'America/Santiago',
  ...over,
})

describe('openTermsByRival', () => {
  it('maps the other person to the terms of the open challenge, newest first wins', () => {
    const out = openTermsByRival(
      [row(), row({ id: 'c0', creator_id: 'ana', rival_id: 'me', status: 'proposed' }), row({ id: 'cx', rival_id: 'zed', frequency_type: 'daily', target_per_week: null })],
      'me',
    )
    expect(out.ana).toEqual({
      id: 'c1',
      status: 'active',
      frequency: { type: 'weekly', target: 3 },
      weeks: 6,
      fineAmount: 4500,
      stakeNote: null,
      startsOn: '2026-11-30',
      timezone: 'America/Santiago',
      canAdd: true,
    })
    expect(out.zed.frequency).toEqual({ type: 'daily' })
  })

  it('ignores closed challenges', () => {
    expect(openTermsByRival([row({ status: 'cancelled' }), row({ status: 'finished' })], 'me')).toEqual({})
  })

  it('keeps a null starts_on for a proposed challenge', () => {
    expect(openTermsByRival([row({ status: 'proposed', starts_on: null })], 'me').ana.startsOn).toBeNull()
  })
})

describe('openTermsByRival canAdd', () => {
  it('active: either player adds', () => {
    expect(openTermsByRival([row({ creator_id: 'ana', rival_id: 'me' })], 'me').ana.canAdd).toBe(true)
  })
  it('proposed: only the creator adds (add_challenge_item raises not_creator for the rival)', () => {
    expect(openTermsByRival([row({ status: 'proposed' })], 'me').ana.canAdd).toBe(true)
    expect(openTermsByRival([row({ status: 'proposed', creator_id: 'ana', rival_id: 'me' })], 'me').ana.canAdd).toBe(false)
  })
})

describe('parseRetoParam', () => {
  it('accepts a uuid, lowercased, and nothing else', () => {
    expect(parseRetoParam('A0000000-0000-4000-8000-00000000000C')).toBe('a0000000-0000-4000-8000-00000000000c')
    expect(parseRetoParam('x,or(1)')).toBeNull()
    expect(parseRetoParam(undefined)).toBeNull()
    expect(parseRetoParam(['a'])).toBeNull()
  })
})

describe('resolveAddMode (?reto= opens Sub-reto, ?amigo= does not)', () => {
  const terms = openTermsByRival([row({ id: 'c1' }), row({ id: 'c2', rival_id: 'zed' })], 'me')
  it('?reto= picks that challenge and its rival', () => {
    expect(resolveAddMode(terms, { reto: 'c2', rival: null })).toEqual({ rivalId: 'zed', terms: terms.zed })
  })
  it('?reto= wins over ?amigo=', () => {
    expect(resolveAddMode(terms, { reto: 'c2', rival: 'ana' })?.rivalId).toBe('zed')
  })
  it('?amigo= stays on Nuevo reto even when that friend already has a challenge', () => {
    expect(resolveAddMode(terms, { reto: null, rival: 'ana' })).toBeNull()
  })
  it('unknown challenge or no param: Nuevo reto', () => {
    expect(resolveAddMode(terms, { reto: 'nope', rival: null })).toBeNull()
    expect(resolveAddMode(terms, { reto: null, rival: 'other' })).toBeNull()
    expect(resolveAddMode(terms, { reto: null, rival: null })).toBeNull()
  })
  it('?reto= still opens a challenge this player cannot add to yet', () => {
    const t = openTermsByRival([row({ status: 'proposed', creator_id: 'ana', rival_id: 'me' })], 'me')
    const mode = resolveAddMode(t, { reto: 'c1', rival: null })
    expect(mode).toEqual({ rivalId: 'ana', terms: t.ana })
    expect(mode?.terms.canAdd).toBe(false)
  })
})

describe('validateAddItemInput', () => {
  const H = 'a0000000-0000-4000-8000-00000000000b'
  const C = 'a0000000-0000-4000-8000-00000000000c'
  it('accepts a weekly target 1..7 and a daily null target', () => {
    expect(validateAddItemInput({ challengeId: C, habitId: H, target: 3 }, 'weekly')).toEqual({ ok: true })
    expect(validateAddItemInput({ challengeId: C, habitId: H, target: null }, 'daily')).toEqual({ ok: true })
  })
  it('rejects a bad target for the frequency', () => {
    for (const target of [0, 8, 1.5, null]) {
      expect(validateAddItemInput({ challengeId: C, habitId: H, target }, 'weekly').ok).toBe(false)
    }
    expect(validateAddItemInput({ challengeId: C, habitId: H, target: 3 }, 'daily').ok).toBe(false)
  })
  it('rejects ids that are not uuids', () => {
    expect(validateAddItemInput({ challengeId: 'x', habitId: H, target: null }, 'daily').ok).toBe(false)
    expect(validateAddItemInput({ challengeId: C, habitId: 'x,or(1)', target: null }, 'daily').ok).toBe(false)
  })
})

describe('stakeFromCategory', () => {
  it('keeps money as a fine and never a note', () => {
    expect(stakeFromCategory('money', 2500, '10 flexiones')).toEqual({
      fineAmount: 2500,
      stakeNote: null,
      stake: 'money',
    })
  })

  it('stores sin multa with no amount and no note', () => {
    expect(stakeFromCategory('none', 2500, 'algo')).toEqual({ fineAmount: 0, stakeNote: null, stake: 'none' })
  })

  it('stores Ejercicio, Comida, Favor and Otra as a note the person can rewrite', () => {
    expect(STAKE_NOTE_PRESET.exercise).toBe('10 flexiones')
    expect(STAKE_NOTE_PRESET.food).toBe('invitas el almuerzo')
    expect(STAKE_NOTE_PRESET.favor).toBe('le debes un favor')
    expect(stakeFromCategory('exercise', 2500, '20 sentadillas')).toEqual({
      fineAmount: 0,
      stakeNote: '20 sentadillas',
      stake: 'custom',
    })
    expect(stakeFromCategory('food', 0, STAKE_NOTE_PRESET.food!)).toMatchObject({ stake: 'custom', fineAmount: 0 })
    expect(stakeFromCategory('favor', 0, 'le debes un café')).toMatchObject({ stakeNote: 'le debes un café' })
    expect(stakeFromCategory('other', 0, 'correr 5 km')).toMatchObject({ stakeNote: 'correr 5 km', stake: 'custom' })
    expect(
      validateChallengeInput({
        ...base,
        ...stakeFromCategory('exercise', 0, '20 sentadillas'),
      }),
    ).toEqual({ ok: true })
    expect(validateChallengeInput({ ...base, ...stakeFromCategory('other', 0, '   ') }).ok).toBe(false)
  })
})

describe('canDeleteChallenge', () => {
  it('lets either player delete a finished, cancelled or declined challenge', () => {
    for (const status of ['finished', 'cancelled', 'declined']) {
      expect(canDeleteChallenge(status, true)).toBe(true)
      expect(canDeleteChallenge(status, false)).toBe(true)
    }
  })

  it('lets either player delete an active challenge, and only the creator delete a proposal', () => {
    expect(canDeleteChallenge('proposed', true)).toBe(true)
    expect(canDeleteChallenge('proposed', false)).toBe(false)
    expect(canDeleteChallenge('active', true)).toBe(true)
    expect(canDeleteChallenge('active', false)).toBe(true)
  })
})

describe('canEditChallenge', () => {
  it('lets only the creator edit a proposed or active challenge', () => {
    expect(canEditChallenge('proposed', true)).toBe(true)
    expect(canEditChallenge('active', true)).toBe(true)
    expect(canEditChallenge('proposed', false)).toBe(false)
    expect(canEditChallenge('active', false)).toBe(false)
    for (const status of ['finished', 'cancelled', 'declined']) {
      expect(canEditChallenge(status, true)).toBe(false)
    }
  })
})

describe('minEditableWeeks', () => {
  it('counts the current week and refuses to shrink below time already lived', () => {
    expect(minEditableWeeks(null, '2026-12-17')).toBe(1)
    expect(minEditableWeeks('2026-12-20', '2026-12-17')).toBe(1)
    expect(minEditableWeeks('2026-12-17', '2026-12-17')).toBe(1)
    expect(minEditableWeeks('2026-11-17', '2026-12-17')).toBe(5)
  })
})

describe('stakeCategoryFromStored', () => {
  it('reads money, a preset, a custom note and no stake', () => {
    expect(stakeCategoryFromStored(2500, null)).toBe('money')
    expect(stakeCategoryFromStored(0, null)).toBe('none')
    expect(stakeCategoryFromStored(0, '10 flexiones')).toBe('exercise')
    expect(stakeCategoryFromStored(0, 'correr 5 km')).toBe('other')
  })
})

describe('termsSummary', () => {
  const t = (o = {}) => ({
    id: 'c1',
    status: 'active',
    frequency: { type: 'weekly' as const, target: 3 },
    weeks: 4,
    fineAmount: 2500,
    stakeNote: null,
    startsOn: null,
    timezone: 'America/Santiago',
    canAdd: true,
    ...o,
  })
  it('weekly: frequency, weeks and fine', () => {
    expect(termsSummary(t())).toEqual(['3 por semana', '4 semanas', '$2.500'])
  })
  it('daily, one week', () => {
    expect(termsSummary(t({ frequency: { type: 'daily' }, weeks: 1 }))).toEqual(['Diario', '1 semana', '$2.500'])
  })
  it('names a stake that is not money', () => {
    expect(termsSummary(t({ fineAmount: 0, stakeNote: null }))).toEqual(['3 por semana', '4 semanas', 'Sin multa'])
    expect(termsSummary(t({ fineAmount: 0, stakeNote: '10 flexiones' }))).toEqual([
      '3 por semana',
      '4 semanas',
      '10 flexiones',
    ])
  })
})

describe('termsFromExisting', () => {
  it('builds add terms from the server "exists" answer: only an active challenge accepts sub-retos', () => {
    const terms = { status: 'active', frequency: { type: 'daily' as const }, weeks: 2, fineAmount: 1000 }
    expect(termsFromExisting('c9', terms)).toMatchObject({ id: 'c9', status: 'active', weeks: 2, canAdd: true })
    expect(termsFromExisting('c9', { ...terms, status: 'proposed' }).canAdd).toBe(false)
  })
})

describe('subRetoTitle', () => {
  const row = {
    creator_id: 'ana',
    creator_habit_id: 'leer',
    rival_habit_id: 'correr' as string | null,
  }
  it('uses the creator habit for the creator and the rival habit once it exists', () => {
    expect(subRetoHabitId(row, 'ana')).toBe('leer')
    expect(subRetoHabitId(row, 'beto')).toBe('correr')
    expect(subRetoHabitId({ ...row, rival_habit_id: null }, 'beto')).toBe('leer')
  })
  it('names the challenge and the other person', () => {
    expect(subRetoTitle('Leer', 'Beto Prueba')).toBe('Leer · Beto')
    expect(subRetoTitle('  ', null)).toBe('Reto')
  })
  it('hides only the habits this person already plays on a live sub-reto', () => {
    const items = [
      { status: 'active', creator_habit_id: 'leer', rival_habit_id: 'correr' },
      { status: 'withdrawn', creator_habit_id: 'gym', rival_habit_id: null },
      { status: 'proposed', creator_habit_id: null, rival_habit_id: 'agua' },
    ]
    expect(takenHabitIds(items, true)).toEqual(['leer'])
    expect(takenHabitIds(items, false)).toEqual(['correr', 'agua'])
  })
})
