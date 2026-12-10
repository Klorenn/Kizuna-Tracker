import { describe, expect, test } from 'vitest'
import {
  completionsByDay,
  monthlyCounts,
  monthlyStack,
  profileStreaks,
  recordFromRows,
  stackRows,
  streakWindow,
  weeklyCounts,
} from '@/lib/stats'

describe('weeklyCounts', () => {
  test('incluye semanas en cero y termina en la semana actual', () => {
    const r = weeklyCounts(['2026-11-23'], 8, '2026-11-25')
    expect(r).toHaveLength(8)
    expect(r.at(-1)).toEqual({ weekStart: '2026-11-23', count: 1 })
    expect(r[0]).toEqual({ weekStart: '2026-10-05', count: 0 })
  })
  test('cuenta fechas distintas', () => {
    expect(weeklyCounts(['2026-11-23', '2026-11-23', '2026-11-24'], 1, '2026-11-25')).toEqual([
      { weekStart: '2026-11-23', count: 2 },
    ])
  })
})

describe('monthlyCounts', () => {
  test('últimos meses en orden con ceros', () => {
    const r = monthlyCounts(['2026-10-05', '2026-11-01', '2026-11-02'], 6, '2026-11-25')
    expect(r).toHaveLength(6)
    expect(r[0]).toEqual({ month: '2026-06', count: 0 })
    expect(r.at(-2)).toEqual({ month: '2026-10', count: 1 })
    expect(r.at(-1)).toEqual({ month: '2026-11', count: 2 })
  })
  test('cruza el año', () => {
    expect(monthlyCounts([], 3, '2026-01-10').map((m) => m.month)).toEqual(['2025-11', '2025-12', '2026-01'])
  })
})

describe('recordFromRows', () => {
  const rows = [
    { id: 'c1', creator_id: 'me', rival_id: 'x', status: 'finished' },
    { id: 'c2', creator_id: 'x', rival_id: 'me', status: 'finished' },
    { id: 'c3', creator_id: 'me', rival_id: 'x', status: 'finished' },
    { id: 'c4', creator_id: 'me', rival_id: 'x', status: 'active' },
  ]
  test('gana con menos fallas que el rival, pierde con más, empate no cuenta', () => {
    const debts = [
      { challenge_id: 'c1', debtor_id: 'x' }, // c1: me 0, x 1 -> gané
      { challenge_id: 'c2', debtor_id: 'me' }, // c2: me 1, x 0 -> perdí
      { challenge_id: 'c3', debtor_id: 'me' },
      { challenge_id: 'c3', debtor_id: 'x' }, // c3: empate
      { challenge_id: 'c4', debtor_id: 'x' }, // activo: no cuenta
    ]
    expect(recordFromRows('me', rows, debts)).toEqual({ won: 1, lost: 1 })
  })
})

describe('streakWindow', () => {
  test('acota por fecha y por filas, siempre bajo el tope de la API', () => {
    const w = streakWindow('2026-11-25')
    expect(w.from).toBe('2025-10-21')
    expect(w.limit).toBeLessThan(1000)
  })
})

describe('profileStreaks', () => {
  const today = '2026-11-25'
  test('considera hábitos semanales y elige el más largo en días equivalentes', () => {
    const daily = { frequency_type: 'daily', target_per_week: null, dates: ['2026-11-24', '2026-11-25'] }
    const weekly = {
      frequency_type: 'weekly',
      target_per_week: 1,
      dates: ['2026-11-02', '2026-11-09', '2026-11-16', '2026-11-23'],
    }
    const r = profileStreaks([daily, weekly], today)
    expect(r.current).toEqual({ value: 4, unit: 'weeks' })
    expect(r.best).toEqual({ value: 4, unit: 'weeks' })
  })
  test('sin hábitos es 0 días', () => {
    expect(profileStreaks([], today).current).toEqual({ value: 0, unit: 'days' })
  })
  test('solo hábitos semanales sin racha: 0 semanas, no 0 días', () => {
    const weekly = { frequency_type: 'weekly', target_per_week: 2, dates: [] as string[] }
    const r = profileStreaks([weekly], today)
    expect(r.current).toEqual({ value: 0, unit: 'weeks' })
    expect(r.best).toEqual({ value: 0, unit: 'weeks' })
  })
  test('con algún hábito diario, el cero se sigue contando en días', () => {
    const daily = { frequency_type: 'daily', target_per_week: null, dates: [] as string[] }
    const weekly = { frequency_type: 'weekly', target_per_week: 1, dates: [] as string[] }
    expect(profileStreaks([daily, weekly], today).current).toEqual({ value: 0, unit: 'days' })
  })
  test('días específicos y protectores: descansos y días protegidos no cortan', () => {
    // 2026-11-25 es miércoles; hábito L-X-V hecho lun 23, vie 20; mié 18 protegido; lun 16 hecho
    const lmv = {
      frequency_type: 'daily',
      target_per_week: null,
      weekdays: [1, 3, 5],
      frozen: ['2026-11-18'],
      dates: ['2026-11-16', '2026-11-20', '2026-11-23'],
    }
    expect(profileStreaks([lmv], today)).toEqual({ current: { value: 3, unit: 'days' }, best: { value: 3, unit: 'days' } })
  })
})

describe('stackRows', () => {
  test('une los conteos por hábito en una fila por período, con total', () => {
    expect(
      stackRows(['2026-11-09', '2026-11-16'], [
        { id: 'a', counts: [1, 2] },
        { id: 'b', counts: [0, 3] },
      ]),
    ).toEqual([
      { bucket: '2026-11-09', total: 1, a: 1, b: 0 },
      { bucket: '2026-11-16', total: 5, a: 2, b: 3 },
    ])
  })
  test('sin hábitos deja filas en cero', () => {
    expect(stackRows(['x'], [])).toEqual([{ bucket: 'x', total: 0 }])
  })
})

describe('completionsByDay', () => {
  test('agrupa por día los hábitos cumplidos, en el orden de los hábitos y sin repetir', () => {
    const map = completionsByDay([
      { id: 'a', dates: ['2026-11-20', '2026-11-21', '2026-11-21'] },
      { id: 'b', dates: ['2026-11-21'] },
    ])
    expect(map.get('2026-11-21')).toEqual(['a', 'b'])
    expect(map.get('2026-11-20')).toEqual(['a'])
    expect(map.get('2026-11-19')).toBeUndefined()
  })
})

describe('monthlyStack', () => {
  // Kizuna Plus shows 12 months: buckets and counts must cover the same months, or this month's
  // check-ins land six months earlier and "Dic" shows nothing (beta report "Este mes, no funciona").
  const gym = { id: 'gym', dates: ['2026-11-23', '2026-11-28', '2026-12-02', '2026-12-08'] }
  const ir = { id: 'ir', dates: ['2026-12-08'] }
  test('con 12 meses, este mes queda en su propia barra', () => {
    const rows = monthlyStack([gym, ir], 12, '2026-12-09')
    expect(rows).toHaveLength(12)
    expect(rows[0].bucket).toBe('2026-01')
    expect(rows[11]).toEqual({ bucket: '2026-12', total: 3, gym: 2, ir: 1 })
    expect(rows[10]).toEqual({ bucket: '2026-11', total: 2, gym: 2, ir: 0 })
    expect(rows[5]).toEqual({ bucket: '2026-06', total: 0, gym: 0, ir: 0 })
  })
  test('con 6 meses, igual que antes', () => {
    const rows = monthlyStack([gym, ir], 6, '2026-12-09')
    expect(rows.map((r) => r.bucket)).toEqual(['2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12'])
    expect(rows[5].total).toBe(3)
  })
})
