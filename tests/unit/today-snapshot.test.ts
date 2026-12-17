import { afterEach, describe, expect, it } from 'vitest'
import {
  TODAY_SNAPSHOT_KEY,
  clearTodaySnapshot,
  hydrateTodaySnapshot,
  parseTodaySnapshot,
  readTodaySnapshot,
  snapshotAgeLabel,
  writeTodaySnapshot,
  type TodaySnapshot,
} from '@/lib/today-snapshot'
import type { ItemOfflineEntry } from '@/lib/item-queue'
import type { OfflineEntry } from '@/lib/offline-queue'
import type { PhotoPendingEntry } from '@/lib/photo-pending-queue'
import type { PendingSum } from '@/lib/quantity-queue'

const HABIT_A = '11111111-1111-4111-8111-111111111111'
const HABIT_B = '22222222-2222-4222-8222-222222222222'
const ITEM_A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const ITEM_B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'

const baseHabit = (id: string, name: string, done: boolean) => ({
  id,
  name,
  icon: 'drop' as const,
  color: 'cielo' as const,
  visibility: 'friends' as const,
  requiresPhoto: false,
  preset: null,
  frequency: { type: 'daily' as const },
  done,
  restsToday: false,
  frozenYesterday: false,
  streak: 1,
  weekCount: 1,
  items: [] as [],
  logType: 'none' as const,
  log: null,
  quantity: null,
  checkinId: done ? '33333333-3333-4333-8333-333333333333' : null,
})

const sample = (): TodaySnapshot => ({
  savedAt: '2026-12-15T14:30:00.000Z',
  localDay: '2026-12-15',
  timeZone: 'America/Santiago',
  habits: [baseHabit(HABIT_A, 'Agua', false), baseHabit(HABIT_B, 'Gym', true)],
  doneCount: 1,
  total: 2,
  bestDailyStreak: 1,
})

function memoryStorage(): Storage {
  const map = new Map<string, string>()
  return {
    get length() {
      return map.size
    },
    clear: () => map.clear(),
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      map.set(k, String(v))
    },
    removeItem: (k) => {
      map.delete(k)
    },
    key: (i) => [...map.keys()][i] ?? null,
  }
}

let storage = memoryStorage()

afterEach(() => {
  clearTodaySnapshot(storage)
  storage = memoryStorage()
})

describe('parseTodaySnapshot', () => {
  it('acepta un snapshot bien formado', () => {
    const snap = sample()
    expect(parseTodaySnapshot(JSON.stringify(snap))).toEqual(snap)
  })

  it('basura → null', () => {
    expect(parseTodaySnapshot(null)).toBeNull()
    expect(parseTodaySnapshot('no json')).toBeNull()
    expect(parseTodaySnapshot('[]')).toBeNull()
    expect(parseTodaySnapshot(JSON.stringify({ ...sample(), localDay: 'hoy' }))).toBeNull()
    expect(parseTodaySnapshot(JSON.stringify({ ...sample(), habits: 'x' }))).toBeNull()
    expect(
      parseTodaySnapshot(
        JSON.stringify({
          ...sample(),
          habits: [{ ...baseHabit(HABIT_A, 'Agua', false), id: 'no-uuid' }],
        }),
      ),
    ).toBeNull()
  })

  it('descarta hábitos mal formados y exige al menos la forma del día', () => {
    const raw = {
      ...sample(),
      habits: [baseHabit(HABIT_A, 'Agua', false), { id: HABIT_B, name: 1 }],
    }
    const parsed = parseTodaySnapshot(JSON.stringify(raw))
    expect(parsed?.habits).toEqual([baseHabit(HABIT_A, 'Agua', false)])
  })
})

describe('write / read / clear', () => {
  it('guarda y lee; clear deja null', () => {
    storage = memoryStorage()
    const snap = sample()
    writeTodaySnapshot(snap, storage)
    expect(readTodaySnapshot(storage)).toEqual(snap)
    expect(storage.getItem(TODAY_SNAPSHOT_KEY)).toBeTruthy()
    clearTodaySnapshot(storage)
    expect(readTodaySnapshot(storage)).toBeNull()
  })
})

describe('hydrateTodaySnapshot', () => {
  it('mismo día: aplica pendingDone y sumas de cantidad', () => {
    const snap: TodaySnapshot = {
      ...sample(),
      habits: [
        baseHabit(HABIT_A, 'Agua', false),
        {
          ...baseHabit(HABIT_B, 'Pasos', false),
          logType: 'quantity',
          quantity: {
            config: { unit: 'steps', label: null, target: 8000, step: 1000, display: 'base', glassMl: 250 },
            total: 1000,
            entries: [],
          },
        },
      ],
      doneCount: 0,
      total: 2,
    }
    const queue: OfflineEntry[] = [{ habitId: HABIT_A, day: '2026-12-15', op: 'check' }]
    const pendingSums: PendingSum[] = [
      { entryId: '44444444-4444-4444-8444-444444444444', habitId: HABIT_B, amount: 500 },
    ]
    const out = hydrateTodaySnapshot(snap, {
      deviceDay: '2026-12-15',
      queue,
      pendingSums,
    })
    expect(out.sameDay).toBe(true)
    expect(out.habits[0].done).toBe(true)
    expect(out.habits[1].quantity?.total).toBe(1500)
    expect(out.doneCount).toBe(1)
  })

  it('otro día: sameDay false y no aplica la cola de hoy', () => {
    const snap = sample()
    const queue: OfflineEntry[] = [{ habitId: HABIT_A, day: '2026-12-15', op: 'check' }]
    const out = hydrateTodaySnapshot(snap, {
      deviceDay: '2026-12-16',
      queue,
      pendingSums: [],
    })
    expect(out.sameDay).toBe(false)
    expect(out.habits[0].done).toBe(false)
  })

  it('mismo día: aplica pasos pendientes y completa el hábito si quedan todos marcados', () => {
    const snap: TodaySnapshot = {
      ...sample(),
      habits: [
        {
          ...baseHabit(HABIT_A, 'Comer bien', false),
          items: [
            { id: ITEM_A, label: 'Desayuno', requiresPhoto: false, checked: true, time: null },
            { id: ITEM_B, label: 'Almuerzo', requiresPhoto: false, checked: false, time: null },
          ],
        },
      ],
      doneCount: 0,
      total: 1,
    }
    const itemQueue: ItemOfflineEntry[] = [
      { habitId: HABIT_A, itemId: ITEM_B, day: '2026-12-15', op: 'check' },
    ]
    const out = hydrateTodaySnapshot(snap, {
      deviceDay: '2026-12-15',
      queue: [],
      pendingSums: [],
      itemQueue,
    })
    expect(out.habits[0].items.map((i) => i.checked)).toEqual([true, true])
    expect(out.habits[0].done).toBe(true)
    expect(out.doneCount).toBe(1)
  })

  it('mismo día: foto pendiente cuenta como hecho (local, sin check-in en servidor)', () => {
    const snap: TodaySnapshot = {
      ...sample(),
      habits: [{ ...baseHabit(HABIT_A, 'Gym', false), requiresPhoto: true, logType: 'workout' }],
      doneCount: 0,
      total: 1,
    }
    const photoPending: PhotoPendingEntry[] = [{ habitId: HABIT_A, day: '2026-12-15' }]
    const out = hydrateTodaySnapshot(snap, {
      deviceDay: '2026-12-15',
      queue: [],
      pendingSums: [],
      photoPending,
    })
    expect(out.habits[0].done).toBe(true)
    expect(out.doneCount).toBe(1)
  })
})

describe('snapshotAgeLabel', () => {
  it('etiqueta corta con hora', () => {
    expect(snapshotAgeLabel('2026-12-15T17:30:00.000Z', new Date('2026-12-15T20:00:00.000Z'))).toMatch(/Datos de/)
  })
})
