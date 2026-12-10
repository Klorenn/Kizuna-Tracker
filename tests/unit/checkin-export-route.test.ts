import { beforeEach, describe, expect, it, vi } from 'vitest'

type Rows = Record<string, unknown[]>
function fakeDb(rows: Rows) {
  const calls: { table: string; filters: [string, string, unknown][] }[] = []
  return {
    calls,
    from(table: string) {
      const call = { table, filters: [] as [string, string, unknown][] }
      calls.push(call)
      const q: Record<string, unknown> = {}
      q.select = () => q
      q.order = () => q
      q.eq = (c: string, v: unknown) => (call.filters.push(['eq', c, v]), q)
      q.is = (c: string, v: unknown) => (call.filters.push(['is', c, v]), q)
      q.range = async (from: number, to: number) => ({ data: (rows[table] ?? []).slice(from, to + 1), error: null })
      return q
    },
  }
}

describe('loadCheckinExportCsv', async () => {
  const { loadCheckinExportCsv } = await import('@/lib/checkin-export-data')
  it("builds the CSV from the user's own non-rejected check-ins", async () => {
    const db = fakeDb({
      habits: [{ id: 'h1', name: 'Gym' }],
      checkins: [
        { id: 'c1', habit_id: 'h1', local_date: '2026-12-01', created_at: '2026-12-01T12:00:00Z' },
        { id: 'c2', habit_id: 'gone', local_date: '2026-12-02', created_at: '2026-12-02T12:00:00Z' },
      ],
    })
    const csv = await loadCheckinExportCsv(db as never, 'me')
    expect(csv).toContain('"fecha","hábito","registrado_en"')
    expect(csv).toContain('"2026-12-01","Gym","2026-12-01T12:00:00Z"')
    expect(csv).toContain('"2026-12-02","Hábito eliminado"')
    expect(db.calls.find((c) => c.table === 'checkins')?.filters).toEqual([
      ['eq', 'user_id', 'me'],
      ['is', 'rejected_at', null],
    ])
    expect(db.calls.find((c) => c.table === 'habits')?.filters).toEqual([['eq', 'user_id', 'me']])
  })
})

describe('GET /api/export/checkins (free, cookie session)', () => {
  const requireUser = vi.fn()
  const load = vi.fn(async () => '﻿"fecha"')
  beforeEach(() => {
    vi.resetModules()
    requireUser.mockReset()
    load.mockClear()
    vi.doMock('@/lib/require-user', () => ({ requireUser }))
    vi.doMock('@/lib/checkin-export-data', () => ({ loadCheckinExportCsv: load }))
  })
  const get = async () => (await import('@/app/api/export/checkins/route')).GET()

  it('401 without a session, and never reads', async () => {
    requireUser.mockResolvedValue({ ok: false, error: 'x', unavailable: false })
    expect((await get()).status).toBe(401)
    expect(load).not.toHaveBeenCalled()
  })
  it('503 when the session could not be checked', async () => {
    requireUser.mockResolvedValue({ ok: false, error: 'x', unavailable: true })
    expect((await get()).status).toBe(503)
  })
  it('any signed-in user gets the CSV as a download (no Plus check)', async () => {
    const supabase = {}
    requireUser.mockResolvedValue({ ok: true, supabase, userId: 'me' })
    const res = await get()
    expect(res.status).toBe(200)
    expect(load).toHaveBeenCalledWith(supabase, 'me')
    expect(res.headers.get('content-type')).toBe('text/csv; charset=utf-8')
    expect(res.headers.get('content-disposition')).toBe('attachment; filename="kizuna-registros.csv"')
    expect(res.headers.get('cache-control')).toBe('private, no-store')
    // text() drops the BOM, so check the bytes: Excel needs it to read UTF-8
    expect([...new Uint8Array(await res.arrayBuffer())]).toEqual([0xef, 0xbb, 0xbf, ...new TextEncoder().encode('"fecha"')])
  })
  it('503 when the read fails', async () => {
    requireUser.mockResolvedValue({ ok: true, supabase: {}, userId: 'me' })
    load.mockRejectedValueOnce(new Error('boom'))
    expect((await get()).status).toBe(503)
  })
})
