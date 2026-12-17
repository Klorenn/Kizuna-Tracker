import { beforeEach, describe, expect, it, vi } from 'vitest'

const rpc = vi.fn()
const revalidatePath = vi.fn()
let ua: string | null = null

vi.mock('@/lib/supabase/server', () => ({ createServerClient: async () => ({ rpc }) }))
vi.mock('next/headers', () => ({ headers: async () => ({ get: () => ua }) }))
vi.mock('next/cache', () => ({ revalidatePath: (...a: unknown[]) => revalidatePath(...a) }))

import { submitFeedback } from '@/app/(app)/perfil/comentarios/actions'

const idle = { status: 'idle' as const }
const form = (kind: string, body: string) => {
  const fd = new FormData()
  fd.set('kind', kind)
  fd.set('body', body)
  return fd
}

describe('submitFeedback', () => {
  beforeEach(() => {
    rpc.mockReset()
    revalidatePath.mockReset()
    ua = null
  })

  it('rejects an invalid body without calling the rpc', async () => {
    const r = await submitFeedback(idle, form('bug', 'corto'))
    expect(r).toEqual({ status: 'error', message: 'Escribe al menos 10 caracteres.' })
    expect(rpc).not.toHaveBeenCalled()
  })

  it('submits with native client and release (major), and revalidates', async () => {
    ua = 'Mozilla/5.0 KizunaNative/12'
    rpc.mockResolvedValue({ data: 'id', error: null })
    const r = await submitFeedback(idle, form('bug', 'La foto no se sube nunca'))
    expect(rpc).toHaveBeenCalledWith('submit_feedback', {
      p_kind: 'bug',
      p_body: 'La foto no se sube nunca',
      p_client: 'native',
      p_release: '12',
    })
    expect(r).toEqual({ status: 'ok', message: '¡Gracias! Lo recibimos.' })
    expect(revalidatePath).toHaveBeenCalledWith('/perfil/comentarios')
  })

  it('submits browser client with a null release', async () => {
    ua = 'Mozilla/5.0 (Macintosh) AppleWebKit/605.1.15 Safari/605.1.15'
    rpc.mockResolvedValue({ data: 'id', error: null })
    await submitFeedback(idle, form('idea', 'Una idea bastante larga'))
    expect(rpc).toHaveBeenCalledWith('submit_feedback', {
      p_kind: 'idea',
      p_body: 'Una idea bastante larga',
      p_client: 'browser',
      p_release: null,
    })
  })

  it('maps the rate limit error', async () => {
    rpc.mockResolvedValue({ data: null, error: { message: 'feedback_rate_limited' } })
    const r = await submitFeedback(idle, form('idea', 'Una idea bastante larga'))
    expect(r).toEqual({ status: 'error', message: 'Llegaste al límite de envíos por hoy. Inténtalo mañana.' })
    expect(revalidatePath).not.toHaveBeenCalled()
  })
})
