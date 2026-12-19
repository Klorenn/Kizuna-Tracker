import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

vi.mock('next/link', () => ({ default: (p: Record<string, unknown>) => createElement('a', { href: p.href as string }, p.children as never) }))
vi.mock('@/app/(admin)/admin/usuarios/actions', () => ({
  adminDeleteCheckin: async () => {},
}))

import { ConfirmSubmit } from '@/components/admin/ConfirmSubmit'
import { CheckinsPanel } from '@/components/admin/UserActivity'

const photo = {
  id: 'c1',
  date: '2026-12-18',
  habitName: 'Gimnasio',
  photo: 'https://signed/a',
  steps: [] as string[],
  rejected: false,
  rejectReason: null,
  hasPhoto: true,
}
const plain = {
  id: 'c2',
  date: '2026-12-17',
  habitName: 'Leer',
  photo: null,
  steps: [] as string[],
  rejected: false,
  rejectReason: null,
  hasPhoto: false,
}

describe('CheckinsPanel photo delete', () => {
  it('asks to delete a photo and says the habit must be done again', () => {
    const html = renderToStaticMarkup(
      createElement(CheckinsPanel, {
        failed: false,
        photosFailed: false,
        items: [photo, plain],
        totals: [],
        page: 1,
        hasMore: false,
        pageHref: () => '/admin',
        userId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
      }),
    )
    expect(html).toContain('Eliminar foto')
    expect(html).toContain('name="checkinId"')
    expect(html).toContain('value="c1"')
    expect(html).not.toContain('value="c2"')
  })
  it('the confirm step says the habit must be done again', () => {
    const html = renderToStaticMarkup(
      createElement(ConfirmSubmit, {
        trigger: 'Eliminar foto',
        question: '¿Eliminar la foto de «Gimnasio» del 18 dic 2026?',
        detail: 'El hábito queda pendiente y hay que hacerlo de nuevo.',
        confirmLabel: 'Sí, eliminar',
        initialOpen: true,
      }),
    )
    expect(html).toContain('El hábito queda pendiente y hay que hacerlo de nuevo.')
    expect(html).toContain('Sí, eliminar')
  })
})
