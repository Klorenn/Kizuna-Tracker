import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import type { GroupPublicPreview, GroupRetoEntry } from '@/lib/groups-contract'

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: () => {}, replace: () => {}, refresh: () => {} }) }))

const { GroupsListView } = await import('@/components/groups/list/GroupsListView')
const { PublicPreviewView } = await import('@/components/groups/explore/PublicPreviewView')
const { ExploreGroupsView } = await import('@/components/groups/explore/ExploreGroupsView')
const { GroupFormBody } = await import('@/components/groups/create/GroupForm')
const { VisibilitySwitch } = await import('@/components/groups/detail/AdminSheets')

const text = (h: string) => h.replace(/<!--.*?-->/g, '').replace(/<[^>]+>/g, '')

const reto = (over: Partial<GroupRetoEntry> = {}): GroupRetoEntry => ({
  id: 'r1',
  kind: 'marca',
  name: 'Ir al gym',
  icon: 'gym',
  targetPerWeek: 3,
  requiresPhoto: false,
  sortOrder: 0,
  next: null,
  ...over,
})

const preview = (over: Partial<GroupPublicPreview> & Record<string, unknown> = {}): GroupPublicPreview =>
  ({
    id: 'g-public',
    name: 'Gym crew',
    icon: 'gym',
    color: 'cielo',
    description: 'Lunes a viernes',
    retos: [reto()],
    memberCount: 4,
    full: false,
    ...over,
  }) as GroupPublicPreview

describe('GroupsListView explore entry', () => {
  it('renders Explorar grupos next to Crear grupo and Tengo un enlace', () => {
    const h = renderToStaticMarkup(
      createElement(GroupsListView, {
        groups: [],
        canCreate: true,
        hrefs: { create: '/grupos/nuevo', group: (id: string) => `/grupos/${id}`, join: (c: string) => `/g/${c}` },
      }),
    )
    expect(text(h)).toContain('Explorar grupos')
    expect(h).toContain('href="/grupos/explorar"')
  })
})

describe('PublicPreviewView', () => {
  const html = (over: Record<string, unknown> = {}) =>
    renderToStaticMarkup(
      createElement(PublicPreviewView, {
        preview: preview({
          username: 'ana_secret',
          displayName: 'Ana Secreta',
          members: [{ username: 'ana_secret', displayName: 'Ana Secreta' }],
          ...over,
        }),
        habits: [],
        alreadyMember: false,
        join: async () => ({ ok: true as const, data: { id: 'g-public' } }),
        onJoined: () => {},
      }),
    )

  it('a preview fixture does not render a member username', () => {
    const h = html()
    expect(text(h)).toContain('Gym crew')
    expect(text(h)).toContain('Lunes a viernes')
    expect(text(h)).toContain('Ir al gym')
    expect(text(h)).toContain('4 miembros')
    expect(h).not.toContain('ana_secret')
    expect(h).not.toContain('Ana Secreta')
    expect(text(h)).not.toContain('Tablero')
    expect(text(h)).not.toContain('@')
  })

  it('shows the join consent line and Unirme when the group is not full', () => {
    const t = text(html())
    expect(t).toContain('Los miembros verán tus registros de estos hábitos, y las fotos de los que pidan foto.')
    expect(t).toContain('Unirme')
  })

  it('a full group says it is complete and does not offer Unirme', () => {
    const t = text(html({ full: true, memberCount: 50 }))
    expect(t).toContain('Este grupo está completo.')
    expect(t).not.toContain('Unirme')
  })
})

describe('ExploreGroupsView', () => {
  it('failed read: LoadFailed, never an empty list', () => {
    const h = renderToStaticMarkup(createElement(ExploreGroupsView, { groups: null, query: null, retryHref: '/grupos/explorar' }))
    expect(text(h)).toContain('No pudimos cargar esto')
    expect(h).toContain('href="/grupos/explorar"')
    expect(text(h)).not.toContain('Todavía no hay grupos públicos')
  })

  it('a card links to the public preview, never the member board', () => {
    const h = renderToStaticMarkup(
      createElement(ExploreGroupsView, {
        groups: [preview()],
        query: null,
        retryHref: '/grupos/explorar',
      }),
    )
    expect(h).toContain('href="/grupos/g-public/vista"')
    expect(h).not.toContain('href="/grupos/g-public"')
    expect(text(h)).toContain('Gym crew')
    expect(h).not.toContain('ana_secret')
  })
})

describe('GroupFormBody visibility', () => {
  it('offers Privado and Público, private by default', () => {
    const h = renderToStaticMarkup(
      createElement(GroupFormBody, {
        draft: {
          name: '',
          icon: 'target',
          color: 'indigo',
          description: '',
          reto: { kind: 'marca', name: '', icon: 'target', targetPerWeek: 3, requiresPhoto: false },
          habit: { kind: 'create' },
        },
        habits: [],
        errors: {},
        serverError: null,
        busy: false,
        onChange: () => {},
        onSubmit: () => {},
      }),
    )
    const t = text(h)
    expect(t).toContain('Privado')
    expect(t).toContain('Público')
    expect(h).toMatch(/Privado[\s\S]*aria-pressed="true"|aria-pressed="true"[\s\S]*Privado/)
  })
})

describe('VisibilitySwitch', () => {
  it('shows the current visibility for an admin', () => {
    const h = renderToStaticMarkup(
      createElement(VisibilitySwitch, {
        visibility: 'private',
        pending: false,
        error: null,
        onChange: () => {},
      }),
    )
    const t = text(h)
    expect(t).toContain('Privado')
    expect(t).toContain('Público')
  })
})
