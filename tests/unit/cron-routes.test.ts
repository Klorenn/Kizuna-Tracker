import { beforeEach, describe, expect, it, vi } from 'vitest'

// Both cron routes authenticate through authorizeCronRequest. A missing `await` there would negate a
// Promise (always truthy) and accept every request, so each route is pinned on all five outcomes.
const HEX = 'c'.repeat(64)
const rpc = vi.fn()

const routes = [
  { name: 'close-periods', load: () => import('@/app/api/cron/close-periods/route') },
  { name: 'reminders', load: () => import('@/app/api/cron/reminders/route') },
]

describe.each(routes)('POST /api/cron/$name authentication', ({ name, load }) => {
  beforeEach(() => {
    vi.resetModules()
    rpc.mockReset()
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.doMock('@/lib/supabase/admin', () => ({ createAdminClient: () => ({ rpc }) }))
    vi.doMock('@/lib/close-periods-repo', () => ({ createClosePeriodsRepo: () => ({}) }))
    vi.doMock('@/lib/close-periods', () => ({ closeDuePeriods: async () => ({ closed: 0, debtsCreated: 0 }), closeGroupWeeks: async () => ({ closed: 0 }) }))
    vi.doMock('@/lib/notify', () => ({ notify: async () => {}, pushPendingNotifications: async () => 0 }))
    vi.doMock('@/lib/reminders', () => ({ dueReminderEntries: () => [], remindersAfterStreakRisk: (d: unknown[]) => d }))
    vi.doMock('@/lib/reminders-repo', () => ({ loadReminderCandidates: async () => [], claimReminders: async () => [] }))
    vi.doMock('@/lib/scheduled-notifications', () => ({ runScheduledNotifications: async () => ({ streakRisk: 0, weeklySummary: 0, streakRiskUserIds: [] }) }))
    process.env.CRON_SECRET = 'env-secret'
  })

  async function post(auth?: string) {
    const { POST } = await load()
    return POST(new Request(`http://x/api/cron/${name}`, { method: 'POST', headers: auth ? { authorization: auth } : {} }))
  }

  it('declares a long enough maxDuration for the evening pushes', async () => {
    if (name !== 'reminders') return
    const mod = (await load()) as { maxDuration?: number }
    expect(mod.maxDuration).toBe(60)
  })

  it('no header -> 401', async () => {
    expect((await post()).status).toBe(401)
    expect(rpc).not.toHaveBeenCalled()
  })

  it('wrong token -> 401', async () => {
    expect((await post('Bearer nope')).status).toBe(401)
  })

  it('wrong 64-hex token the database rejects -> 401', async () => {
    rpc.mockResolvedValue({ data: false, error: null })
    expect((await post(`Bearer ${HEX}`)).status).toBe(401)
  })

  it('valid env secret -> 200', async () => {
    expect((await post('Bearer env-secret')).status).toBe(200)
    // an env-secret request performs no database secret check
    expect(rpc).not.toHaveBeenCalledWith('cron_secret_valid', expect.anything())
  })

  it('valid database secret -> 200', async () => {
    delete process.env.CRON_SECRET
    rpc.mockResolvedValue({ data: true, error: null })
    expect((await post(`Bearer ${HEX}`)).status).toBe(200)
    expect(rpc).toHaveBeenCalledWith('cron_secret_valid', { p_secret: HEX })
  })

  it('database RPC error -> 401', async () => {
    delete process.env.CRON_SECRET
    rpc.mockResolvedValue({ data: null, error: { message: 'boom' } })
    expect((await post(`Bearer ${HEX}`)).status).toBe(401)
  })
})

describe('POST /api/cron/reminders: Expo receipts', () => {
  beforeEach(() => {
    vi.resetModules()
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.doMock('@/lib/supabase/admin', () => ({ createAdminClient: () => ({ rpc }) }))
    vi.doMock('@/lib/notify', () => ({ notify: async () => {}, pushPendingNotifications: async () => 0 }))
    vi.doMock('@/lib/reminders', () => ({ dueReminderEntries: () => [], remindersAfterStreakRisk: (d: unknown[]) => d }))
    vi.doMock('@/lib/reminders-repo', () => ({ loadReminderCandidates: async () => [], claimReminders: async () => [] }))
    vi.doMock('@/lib/scheduled-notifications', () => ({ runScheduledNotifications: async () => ({ streakRisk: 0, weeklySummary: 0, streakRiskUserIds: [] }) }))
    process.env.CRON_SECRET = 'env-secret'
  })
  const call = async () => {
    const { POST } = await import('@/app/api/cron/reminders/route')
    return POST(new Request('http://x/api/cron/reminders', { method: 'POST', headers: { authorization: 'Bearer env-secret' } }))
  }

  it('checks the receipts and reports how many tickets it processed', async () => {
    const check = vi.fn(async () => ({ checked: 4, tokensRemoved: 1, ticketsRemoved: 3 }))
    vi.doMock('@/lib/push-receipts', () => ({ checkPushReceipts: check, supabaseReceiptDeps: () => ({}) }))
    const res = await call()
    expect(check).toHaveBeenCalledOnce()
    expect(await res.json()).toMatchObject({ receipts: { checked: 4, tokensRemoved: 1, ticketsRemoved: 3 } })
  })
  it('a receipts failure never fails the cron', async () => {
    vi.doMock('@/lib/push-receipts', () => ({ checkPushReceipts: async () => { throw new Error('boom') }, supabaseReceiptDeps: () => ({}) }))
    const res = await call()
    expect(res.status).toBe(200)
    expect(await res.json()).toMatchObject({ receipts: null })
  })
})

describe('POST /api/cron/reminders: one evening push per user', () => {
  it('skips the daily reminder of a user that got streak_risk in the same run', async () => {
    vi.resetModules()
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const claim = vi.fn(async (_db: unknown, due: { id: string }[]) => due.map((d) => d.id))
    const sent: string[] = []
    vi.doMock('@/lib/supabase/admin', () => ({ createAdminClient: () => ({ rpc }) }))
    vi.doMock('@/lib/notify', () => ({ notify: async (id: string) => void sent.push(id), pushPendingNotifications: async () => 0 }))
    vi.doMock('@/lib/reminders-repo', () => ({ loadReminderCandidates: async () => [], claimReminders: claim }))
    vi.doMock('@/lib/reminders', async (orig) => ({
      ...(await orig<typeof import('@/lib/reminders')>()),
      dueReminderEntries: () => [
        { id: 'u1', localDate: '2026-11-22' },
        { id: 'u2', localDate: '2026-11-22' },
      ],
    }))
    vi.doMock('@/lib/scheduled-notifications', () => ({
      runScheduledNotifications: async () => ({ streakRisk: 1, weeklySummary: 0, streakRiskUserIds: ['u1'] }),
    }))
    vi.doMock('@/lib/push-receipts', () => ({ checkPushReceipts: async () => null, supabaseReceiptDeps: () => ({}) }))
    process.env.CRON_SECRET = 'env-secret'
    const { POST } = await import('@/app/api/cron/reminders/route')
    const res = await POST(new Request('http://x/api/cron/reminders', { method: 'POST', headers: { authorization: 'Bearer env-secret' } }))
    const body = await res.json()
    expect(claim.mock.calls[0][1]).toEqual([{ id: 'u2', localDate: '2026-11-22' }])
    expect(sent).toEqual(['u2'])
    expect(body).toMatchObject({ reminded: 1, streakRisk: 1 })
    expect(body).not.toHaveProperty('streakRiskUserIds')
  })
})
