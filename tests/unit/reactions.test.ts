import { describe, expect, it } from 'vitest'
import { applyReaction, emptyReactions, parseReaction, REACTIONS, reactionsLabel, reactorsLine, settleReaction, summarizeReactions } from '@/lib/reactions'

const ME = 'me'
const row = (checkin_id: string, user_id: string, emoji: string, display_name: string | null = user_id) => ({
  checkin_id,
  user_id,
  emoji,
  display_name,
})

describe('parseReaction', () => {
  it('accepts only the fixed set', () => {
    expect(REACTIONS).toEqual(['🔥', '💪', '👏', '❤️'])
    for (const e of REACTIONS) expect(parseReaction(e)).toBe(e)
    expect(parseReaction('😀')).toBeNull()
    expect(parseReaction('')).toBeNull()
    expect(parseReaction(undefined)).toBeNull()
  })
})

describe('summarizeReactions', () => {
  it('counts per emoji in the fixed order, with who reacted and the viewer own pick', () => {
    const by = summarizeReactions(
      [row('c1', 'ana', '👏', 'Ana'), row('c1', ME, '🔥', 'Yo'), row('c1', 'beto', '🔥', 'Beto'), row('c2', 'ana', '❤️', 'Ana')],
      ME,
    )
    expect(by.get('c1')).toEqual({
      counts: [
        { emoji: '🔥', count: 2, names: ['Tú', 'Beto'] },
        { emoji: '👏', count: 1, names: ['Ana'] },
      ],
      mine: '🔥',
    })
    expect(by.get('c2')?.mine).toBeNull()
  })

  it('drops unknown emoji and names a missing profile', () => {
    const by = summarizeReactions([row('c1', 'x', '😀'), row('c1', 'y', '💪', null)], ME)
    expect(by.get('c1')?.counts).toEqual([{ emoji: '💪', count: 1, names: ['Alguien'] }])
  })
})

describe('applyReaction (optimistic)', () => {
  const base = { counts: [{ emoji: '🔥' as const, count: 1, names: ['Ana'] }], mine: null }

  it('adds the viewer reaction', () => {
    expect(applyReaction(base, '🔥')).toEqual({ counts: [{ emoji: '🔥', count: 2, names: ['Tú', 'Ana'] }], mine: '🔥' })
  })

  it('switches from one emoji to another', () => {
    const mine = applyReaction(base, '🔥')
    expect(applyReaction(mine, '❤️')).toEqual({
      counts: [
        { emoji: '🔥', count: 1, names: ['Ana'] },
        { emoji: '❤️', count: 1, names: ['Tú'] },
      ],
      mine: '❤️',
    })
  })

  it('removes it (null) and drops an empty count', () => {
    const mine = applyReaction(emptyReactions(), '👏')
    expect(applyReaction(mine, null)).toEqual(emptyReactions())
  })
})

describe('reactionsLabel', () => {
  it('reads who reacted for screen readers', () => {
    expect(reactionsLabel({ emoji: '🔥', count: 2, names: ['Tú', 'Ana'] })).toBe('🔥 2: Tú y Ana')
    expect(reactionsLabel({ emoji: '👏', count: 3, names: ['Ana', 'Beto', 'Cata'] })).toBe('👏 3: Ana, Beto y Cata')
  })
})

describe('reactorsLine', () => {
  const s = (counts: { emoji: '🔥' | '👏'; count: number; names: string[] }[]) => ({ counts, mine: null })
  it('says who reacted, short', () => {
    expect(reactorsLine(emptyReactions())).toBeNull()
    expect(reactorsLine(s([{ emoji: '🔥', count: 1, names: ['Tú'] }]))).toBe('Reaccionaste')
    expect(reactorsLine(s([{ emoji: '🔥', count: 1, names: ['Ana'] }]))).toBe('Ana reaccionó')
    expect(reactorsLine(s([{ emoji: '🔥', count: 2, names: ['Tú', 'Ana'] }]))).toBe('Tú y Ana reaccionaron')
    expect(
      reactorsLine(s([{ emoji: '🔥', count: 3, names: ['Ana', 'Beto', 'Cata'] }, { emoji: '👏', count: 2, names: ['Dani', 'Eli'] }])),
    ).toBe('Ana, Beto y 3 más reaccionaron')
  })
})

describe('settleReaction', () => {
  it('the latest tap saved: shows what the server stored and remembers it', () => {
    expect(settleReaction({ seq: 2, confirmed: null }, 2, { ok: true, mine: '🔥' })).toEqual({
      sync: { seq: 2, confirmed: '🔥' },
      show: '🔥',
      failed: false,
    })
  })
  it('a late success of a superseded tap is ignored entirely (screen and confirmed state)', () => {
    expect(settleReaction({ seq: 3, confirmed: null }, 2, { ok: true, mine: '🔥' })).toEqual({
      sync: { seq: 3, confirmed: null },
      show: undefined,
      failed: false,
    })
  })
  it('a superseded tap that failed is ignored: no rollback to a stale state', () => {
    expect(settleReaction({ seq: 3, confirmed: '💪' }, 2, { ok: false, error: 'x' })).toEqual({
      sync: { seq: 3, confirmed: '💪' },
      show: undefined,
      failed: false,
    })
  })
  it('the latest tap failed: back to the last reaction the server confirmed', () => {
    expect(settleReaction({ seq: 3, confirmed: '👏' }, 3, { ok: false, error: 'x' })).toEqual({
      sync: { seq: 3, confirmed: '👏' },
      show: '👏',
      failed: true,
    })
  })
})

