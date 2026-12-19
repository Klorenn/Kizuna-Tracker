import { formatCLP } from '@/domain/ledger'
import type { Frequency } from '@/domain/types'

export type RejectReason = 'not_habit' | 'duplicate' | 'unclear' | 'other'

export const REJECT_REASONS: readonly RejectReason[] = ['not_habit', 'duplicate', 'unclear', 'other']

export const REJECT_LABEL: Record<RejectReason, string> = {
  not_habit: 'No es del hábito',
  duplicate: 'Foto repetida',
  unclear: 'No se ve nada',
  other: 'Otro',
}

export const MAX_FINE = 10_000_000
export const MAX_WEEKS = 52
/** A written consequence replaces the fine. Money and a note never travel together. */
export const MAX_STAKE_NOTE = 80

export type StakeKind = 'money' | 'none' | 'custom'

/**
 * How the form presents the stake. Money and "sin multa" write fine_amount only.
 * The other four write stake_note and a zero fine. No extra column.
 */
export type StakeCategory = 'money' | 'exercise' | 'food' | 'favor' | 'other' | 'none'

export const STAKE_CATEGORIES: readonly { value: StakeCategory; label: string }[] = [
  { value: 'money', label: 'Plata' },
  { value: 'exercise', label: 'Ejercicio' },
  { value: 'food', label: 'Comida' },
  { value: 'favor', label: 'Favor' },
  { value: 'other', label: 'Otra' },
  { value: 'none', label: 'Sin multa' },
]

/** Starting text for the three named categories. Otra starts empty. The person can replace it. */
export const STAKE_NOTE_PRESET: Partial<Record<StakeCategory, string>> = {
  exercise: '10 flexiones',
  food: 'invitas el almuerzo',
  favor: 'le debes un favor',
}

/** The pair the database already stores. Money never carries a note. A note never carries a fine. */
export function stakeFromCategory(
  category: StakeCategory,
  amount: number,
  note: string,
): { fineAmount: number; stakeNote: string | null; stake: StakeKind } {
  if (category === 'money') return { fineAmount: amount, stakeNote: null, stake: 'money' }
  if (category === 'none') return { fineAmount: 0, stakeNote: null, stake: 'none' }
  return { fineAmount: 0, stakeNote: note, stake: 'custom' }
}

/**
 * Active, finished, cancelled or declined: either player. A proposal nobody accepted yet: only the creator.
 * Deleting removes the challenge, its sub-retos and its debts, paid or not.
 */
export function canDeleteChallenge(status: string, viewerIsCreator: boolean): boolean {
  if (status === 'active' || status === 'finished' || status === 'cancelled' || status === 'declined') return true
  if (status === 'proposed') return viewerIsCreator
  return false
}

/** The creator can change frequency, weeks and the stake while the challenge is still proposed or active. */
export function canEditChallenge(status: string, viewerIsCreator: boolean): boolean {
  return viewerIsCreator && (status === 'proposed' || status === 'active')
}

/**
 * Weeks already underway, counting the current one. A challenge that has not started can still be 1 week.
 * `startsOn` and `today` are `YYYY-MM-DD` in the challenge timezone.
 */
export function minEditableWeeks(startsOn: string | null, today: string): number {
  if (!startsOn || today < startsOn) return 1
  const start = Date.parse(`${startsOn}T00:00:00Z`)
  const now = Date.parse(`${today}T00:00:00Z`)
  if (!Number.isFinite(start) || !Number.isFinite(now)) return 1
  const days = Math.floor((now - start) / 86_400_000)
  return Math.min(MAX_WEEKS, Math.max(1, Math.floor(days / 7) + 1))
}

/** The stake control that matches what the database already stored. A note that is not a preset is "Otra". */
export function stakeCategoryFromStored(fineAmount: number, stakeNote: string | null | undefined): StakeCategory {
  if (fineAmount > 0) return 'money'
  const note = normalizeStakeNote(stakeNote)
  if (!note) return 'none'
  const preset = (Object.entries(STAKE_NOTE_PRESET) as [StakeCategory, string][]).find(([, text]) => text === note)
  return preset ? preset[0] : 'other'
}

export type ChallengeInput = {
  rivalId: string
  habitId: string
  frequency: Frequency
  weeks: number
  fineAmount: number
  /** Trimmed before it is stored. Empty means there is no written consequence. */
  stakeNote?: string | null
  /**
   * How the form meant the stake. Omitted inputs are inferred: a fine above 0 is money,
   * a note with no fine is a consequence, and neither is "sin multa".
   */
  stake?: StakeKind
}

export function normalizeStakeNote(note: string | null | undefined): string | null {
  const trimmed = note?.trim() ?? ''
  return trimmed.length === 0 ? null : trimmed
}

/** What a card or a summary shows for the stake. Money stays a CLP amount. */
export function stakeLabel(fineAmount: number, stakeNote: string | null | undefined): string {
  if (fineAmount > 0) return formatCLP(fineAmount)
  return normalizeStakeNote(stakeNote) ?? 'Sin multa'
}

/** Same stake, as a short phrase in a subtitle or a notification. */
export function stakePhrase(fineAmount: number, stakeNote: string | null | undefined): string {
  if (fineAmount > 0) return `multa ${formatCLP(fineAmount)}`
  const note = normalizeStakeNote(stakeNote)
  return note ?? 'sin multa'
}

export type ChallengeTermsInput = {
  frequency: Frequency
  weeks: number
  fineAmount: number
  stakeNote?: string | null
  stake?: StakeKind
}

/** Frequency, duration and stake. Creating a challenge also requires a friend and a habit. */
export function validateChallengeTerms(input: ChallengeTermsInput): { ok: true } | { ok: false; error: string } {
  if (
    input.frequency.type === 'weekly' &&
    (!Number.isInteger(input.frequency.target) || input.frequency.target < 1 || input.frequency.target > 7)
  ) {
    return { ok: false, error: 'Elige entre 1 y 7 días por semana.' }
  }
  if (!Number.isInteger(input.weeks) || input.weeks < 1 || input.weeks > MAX_WEEKS) {
    return { ok: false, error: 'La duración va de 1 a 52 semanas.' }
  }
  const note = normalizeStakeNote(input.stakeNote)
  const stake: StakeKind = input.stake ?? (input.fineAmount > 0 ? 'money' : note ? 'custom' : 'none')
  if (stake === 'money') {
    if (!Number.isInteger(input.fineAmount) || input.fineAmount < 1 || input.fineAmount > MAX_FINE) {
      return { ok: false, error: 'La multa debe ser un monto entero entre $1 y $10.000.000.' }
    }
    if (note) return { ok: false, error: 'Elige multa o una consecuencia, no las dos.' }
  } else if (stake === 'none') {
    if (input.fineAmount !== 0 || note) return { ok: false, error: 'Sin multa no lleva monto ni consecuencia.' }
  } else {
    if (input.fineAmount !== 0) return { ok: false, error: 'Elige multa o una consecuencia, no las dos.' }
    if (!note) return { ok: false, error: 'Escribe la consecuencia.' }
    if (note.length > MAX_STAKE_NOTE) return { ok: false, error: 'La consecuencia puede tener hasta 80 caracteres.' }
  }
  return { ok: true }
}

export function validateChallengeInput(input: ChallengeInput): { ok: true } | { ok: false; error: string } {
  if (!input.rivalId) return { ok: false, error: 'Elige a quién retar.' }
  if (!input.habitId) return { ok: false, error: 'Elige un hábito.' }
  return validateChallengeTerms(input)
}

export function parseNewChallengeParams(params: URLSearchParams): { habitId: string | null; habitLocked: boolean } {
  const habitId = params.get('habito')
  return habitId ? { habitId, habitLocked: true } : { habitId: null, habitLocked: false }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** `/retos/nuevo?amigo=<id>` (from a friend's profile): the friend to preselect, uuid only. */
export function parseRivalParam(value: unknown): string | null {
  return typeof value === 'string' && UUID.test(value) ? value.toLowerCase() : null
}

/** Statuses that count as "you already have a challenge with that person". */
export const OPEN_CHALLENGE_STATUSES = ['proposed', 'active'] as const

/**
 * Other person -> id of the open (proposed or active) challenge shared with them. Rows are expected
 * newest first, so the first one per person wins.
 */
export function openChallengeByRival(
  rows: { id: string; creator_id: string; rival_id: string; status: string }[],
  me: string,
): Record<string, string> {
  const out: Record<string, string> = {}
  for (const r of rows) {
    if (!(OPEN_CHALLENGE_STATUSES as readonly string[]).includes(r.status)) continue
    const other = r.creator_id === me ? r.rival_id : r.creator_id
    if (!(other in out)) out[other] = r.id
  }
  return out
}

export function existingChallengeMessage(username: string | null): string {
  return username ? `Ya tienes un reto con @${username}` : 'Ya tienes un reto con esta persona'
}

export type OpenTermsRow = {
  id: string
  creator_id: string
  rival_id: string
  status: string
  frequency_type: string
  target_per_week: number | null
  weeks: number
  fine_amount: number
  stake_note?: string | null
  starts_on: string | null
  timezone: string
}

/** The terms a new sub-reto inherits: the challenge decides frequency, weeks and fine, not the form. */
export type OpenTerms = {
  id: string
  status: string
  frequency: Frequency
  weeks: number
  fineAmount: number
  stakeNote: string | null
  startsOn: string | null
  timezone: string
  /** Active: either player adds a sub-reto. Proposed: only the creator (the rival answers the whole challenge). */
  canAdd: boolean
  /** What the person picks in Sub-reto, e.g. "Leer · Beto". Absent until the page knows the habit. */
  title?: string
  /** Habits this person already plays on a live sub-reto. The form does not offer them again. */
  takenHabitIds?: readonly string[]
}

/** Other person -> terms of the open challenge shared with them. Rows newest first: the first per person wins. */
export function openTermsByRival(rows: OpenTermsRow[], me: string): Record<string, OpenTerms> {
  const out: Record<string, OpenTerms> = {}
  for (const r of rows) {
    if (!(OPEN_CHALLENGE_STATUSES as readonly string[]).includes(r.status)) continue
    const other = r.creator_id === me ? r.rival_id : r.creator_id
    if (other in out) continue
    out[other] = {
      id: r.id,
      status: r.status,
      frequency:
        r.frequency_type === 'weekly' ? { type: 'weekly', target: r.target_per_week ?? 1 } : { type: 'daily' },
      weeks: r.weeks,
      fineAmount: r.fine_amount,
      stakeNote: normalizeStakeNote(r.stake_note),
      startsOn: r.starts_on,
      timezone: r.timezone,
      canAdd: r.status === 'active' || r.creator_id === me,
    }
  }
  return out
}

/** The habit this person already plays. The rival's own habit wins once they have chosen one. */
export function subRetoHabitId(
  row: { creator_id: string; creator_habit_id: string | null; rival_habit_id: string | null },
  me: string,
): string | null {
  if (row.creator_id === me) return row.creator_habit_id
  return row.rival_habit_id ?? row.creator_habit_id
}

/** Row label so Sub-reto is a challenge, not a second friend picker. */
export function subRetoTitle(habit: string | null | undefined, friendName: string | null | undefined): string {
  const what = habit?.trim() || 'Reto'
  const who = friendName?.trim().split(/\s+/)[0]
  return who ? `${what} · ${who}` : what
}

/** Habits already on this person's side of a live sub-reto. Declined and withdrawn do not count. */
export function takenHabitIds(
  items: readonly { status: string; creator_habit_id: string | null; rival_habit_id: string | null }[],
  mine: boolean,
): string[] {
  const ids = items
    .filter((item) => item.status === 'proposed' || item.status === 'active')
    .map((item) => (mine ? item.creator_habit_id : item.rival_habit_id))
    .filter((id): id is string => !!id)
  return [...new Set(ids)]
}

/** `/retos/nuevo?reto=<id>` (from a challenge): the challenge to add a sub-reto to, uuid only. */
export function parseRetoParam(value: unknown): string | null {
  return typeof value === 'string' && UUID.test(value) ? value.toLowerCase() : null
}

/**
 * Sub-reto opened from `?reto=`. Returned even when this player cannot add yet, so the screen
 * can open on that challenge. `rival` (`?amigo=`) never forces Sub-reto: Nuevo reto stays a new challenge.
 */
export function resolveAddMode(
  termsByRival: Record<string, OpenTerms>,
  params: { reto: string | null; rival?: string | null },
): { rivalId: string; terms: OpenTerms } | null {
  if (!params.reto) return null
  const hit = Object.entries(termsByRival).find(([, t]) => t.id === params.reto)
  return hit ? { rivalId: hit[0], terms: hit[1] } : null
}

export type AddItemInput = { challengeId: string; habitId: string; target: number | null }

/** Weekly challenges need a 1..7 target, daily ones take none; ids must be uuids. */
export function validateAddItemInput(
  input: AddItemInput,
  frequencyType: 'daily' | 'weekly',
): { ok: true } | { ok: false; error: string } {
  if (!UUID.test(input.challengeId)) return { ok: false, error: 'Este reto ya no existe.' }
  if (!UUID.test(input.habitId)) return { ok: false, error: 'Elige un hábito.' }
  if (frequencyType === 'weekly') {
    if (typeof input.target !== 'number' || !Number.isInteger(input.target) || input.target < 1 || input.target > 7) {
      return { ok: false, error: 'Elige entre 1 y 7 días por semana.' }
    }
  } else if (input.target !== null) {
    return { ok: false, error: 'Este reto es diario: el sub-reto no lleva días por semana.' }
  }
  return { ok: true }
}

/** "3 por semana", "4 semanas", "$2.500": the inherited terms, as read-only lines of the add form. */
export function termsSummary(t: OpenTerms): string[] {
  return [
    t.frequency.type === 'weekly' ? `${t.frequency.target} por semana` : 'Diario',
    `${t.weeks} ${t.weeks === 1 ? 'semana' : 'semanas'}`,
    stakeLabel(t.fineAmount, t.stakeNote),
  ]
}

/**
 * Terms from the server's "a challenge already exists" answer. It does not say who created it, so only an active
 * challenge (either player adds) is treated as open to sub-retos; a proposed one just points at it.
 */
export function termsFromExisting(
  id: string,
  t: { status: string; frequency: Frequency; weeks: number; fineAmount: number; stakeNote?: string | null },
): OpenTerms {
  return { id, ...t, stakeNote: normalizeStakeNote(t.stakeNote), startsOn: null, timezone: '', canAdd: t.status === 'active' }
}
