import { MAX_EXERCISES } from './logs'

// Workout routines: named, ordered lists of exercises. Pure, no I/O.

export const MAX_ROUTINES = 10
export const ROUTINE_NAME_MAX = 40

export type Routine = { id: string; name: string; exerciseIds: string[] }

export function validateRoutine(
  name: string,
  exerciseIds: string[],
): { ok: true; name: string } | { ok: false; error: string } {
  const trimmed = name.trim()
  if (trimmed.length === 0) return { ok: false, error: 'Ponle un nombre a la rutina.' }
  if (trimmed.length > ROUTINE_NAME_MAX) {
    return { ok: false, error: `El nombre puede tener hasta ${ROUTINE_NAME_MAX} caracteres.` }
  }
  if (exerciseIds.length === 0) return { ok: false, error: 'Agrega al menos un ejercicio.' }
  if (exerciseIds.length > MAX_EXERCISES) {
    return { ok: false, error: `Una rutina puede tener hasta ${MAX_EXERCISES} ejercicios.` }
  }
  if (new Set(exerciseIds).size !== exerciseIds.length) {
    return { ok: false, error: 'Ese ejercicio ya está en la rutina.' }
  }
  return { ok: true, name: trimmed }
}

export function routinesFromRows(
  rows: { id: string; name: string; workout_routine_exercises: { exercise_id: string; position: number }[] }[],
): Routine[] {
  return rows
    .map((r) => ({
      id: r.id,
      name: r.name,
      exerciseIds: [...r.workout_routine_exercises].sort((a, b) => a.position - b.position).map((e) => e.exercise_id),
    }))
    .sort((a, b) => a.name.localeCompare(b.name, 'es'))
}

/** Moves the item one slot up (-1) or down (1). Returns a copy; a no-op at the edges. */
export function moveItem<T>(list: readonly T[], index: number, dir: -1 | 1): T[] {
  const out = [...list]
  const to = index + dir
  if (index < 0 || index >= out.length || to < 0 || to >= out.length) return out
  ;[out[index], out[to]] = [out[to], out[index]]
  return out
}

export type RoutineDraft = { name: string; exerciseIds: string[] }

export type RoutineDraftAction =
  | { type: 'rename'; name: string }
  | { type: 'add'; id: string }
  | { type: 'remove'; index: number }
  | { type: 'move'; index: number; dir: -1 | 1 }

/** Pure state transitions for the routine editor. */
export function editRoutineDraft(draft: RoutineDraft, action: RoutineDraftAction): RoutineDraft {
  switch (action.type) {
    case 'rename':
      return { ...draft, name: action.name }
    case 'add':
      return draft.exerciseIds.includes(action.id) ? draft : { ...draft, exerciseIds: [...draft.exerciseIds, action.id] }
    case 'remove':
      return { ...draft, exerciseIds: draft.exerciseIds.filter((_, i) => i !== action.index) }
    case 'move':
      return { ...draft, exerciseIds: moveItem(draft.exerciseIds, action.index, action.dir) }
  }
}

/** Removes exercises that are no longer active (archived) so a routine can be saved. */
export function dropArchived(ids: string[], activeIds: ReadonlySet<string>): { ids: string[]; dropped: number } {
  const kept = ids.filter((id) => activeIds.has(id))
  return { ids: kept, dropped: ids.length - kept.length }
}

export function archivedNote(dropped: number): string | null {
  if (dropped <= 0) return null
  return dropped === 1
    ? 'Quitamos 1 ejercicio archivado de esta rutina.'
    : `Quitamos ${dropped} ejercicios archivados de esta rutina.`
}
