import { isLocalDate, isUuid } from '@/domain/groups'
import { QUANTITY_UNITS, type QuantityConfig, type QuantityUnit } from '@/domain/quantity'
import type {
  GroupBoardRow,
  GroupCommitment,
  GroupDetail,
  GroupLoaded,
  GroupPerson,
  GroupPublicPreview,
  GroupRetoEntry,
  GroupRetoKind,
  GroupRetoNext,
  GroupRole,
  GroupSummary,
  GroupVisibility,
  GroupWallCursor,
  GroupWallItem,
  GroupWallPage,
  GroupWeek,
  GroupWeekReto,
  GroupWeekRow,
  GroupWeekRowReto,
} from '@/lib/groups-contract'
import { GROUP_LOAD_COPY, GROUP_SIGN_IN_COPY, groupErrorCode, isNotFoundCode } from '@/lib/groups-copy'
import * as rpc from '@/lib/groups-rpc'
import type { GroupsClient, RpcAnswer } from '@/lib/groups-rpc'
import { createServerClient } from '@/lib/supabase/server'

/**
 * Loaders: server-side reads over the Grupos RPCs (through `groups-rpc`), mapped to the contract types.
 * A failed call, a thrown call or a row that does not have the expected shape is an error state, never an
 * empty list. `group_not_found` / `not_group_member` are the not-found state (`notFound: true`).
 * Every loader takes an optional client (a server action that already checked the session passes its own).
 */

export const WALL_PAGE_SIZE = 20
/** The database clamps `p_limit` to 50 and a page asks for one extra row to know whether there is more. */
const WALL_MAX_PAGE = 49
export const HISTORY_DEFAULT = 12

const NOT_FOUND_COPY = 'No encontramos ese grupo.'
const COPY = {
  groups: GROUP_LOAD_COPY,
  group: 'No pudimos cargar el grupo. Inténtalo de nuevo.',
  board: 'No pudimos cargar el tablero. Inténtalo de nuevo.',
  wall: 'No pudimos cargar el muro. Inténtalo de nuevo.',
  history: 'No pudimos cargar las semanas anteriores. Inténtalo de nuevo.',
  week: 'No pudimos cargar esa semana. Inténtalo de nuevo.',
  invite: 'No pudimos cargar la invitación. Inténtalo de nuevo.',
  explore: 'No pudimos cargar los grupos. Inténtalo de nuevo.',
  preview: 'No pudimos cargar el grupo. Inténtalo de nuevo.',
} as const

export const EXPLORE_PAGE_SIZE = 20

export const notFound = (): { ok: false; error: string; notFound: true } => ({ ok: false, error: NOT_FOUND_COPY, notFound: true })

// strict readers: a field of the wrong type means the answer cannot be trusted ----------------------------------------

export class Malformed extends Error {}
class Missing extends Error {}

export type Row = Record<string, unknown>

export function row(v: unknown): Row {
  if (!v || typeof v !== 'object' || Array.isArray(v)) throw new Malformed('row')
  return v as Row
}
export function str(o: Row, k: string): string {
  const v = o[k]
  if (typeof v !== 'string') throw new Malformed(k)
  return v
}
export function strOrNull(o: Row, k: string): string | null {
  const v = o[k]
  if (v === null || v === undefined) return null
  if (typeof v !== 'string') throw new Malformed(k)
  return v
}
function num(o: Row, k: string): number {
  const v = o[k]
  if (typeof v !== 'number' || !Number.isFinite(v)) throw new Malformed(k)
  return v
}
function numOrNull(o: Row, k: string): number | null {
  const v = o[k]
  if (v === null || v === undefined) return null
  if (typeof v !== 'number' || !Number.isFinite(v)) throw new Malformed(k)
  return v
}
/** PostgREST may hand a `numeric` column over as a string. */
function numeric(o: Row, k: string): number {
  const v = o[k]
  if (typeof v === 'number' && Number.isFinite(v)) return v
  if (typeof v === 'string' && v.trim() !== '') {
    const n = Number(v)
    if (Number.isFinite(n)) return n
  }
  throw new Malformed(k)
}
function numericOrNull(o: Row, k: string): number | null {
  const v = o[k]
  if (v === null || v === undefined) return null
  return numeric(o, k)
}
export function bool(o: Row, k: string): boolean {
  const v = o[k]
  if (typeof v !== 'boolean') throw new Malformed(k)
  return v
}
export function boolOrNull(o: Row, k: string): boolean | null {
  const v = o[k]
  if (v === null || v === undefined) return null
  if (typeof v !== 'boolean') throw new Malformed(k)
  return v
}
function voteOrNull(o: Row, k: string): 'o' | 'x' | null {
  const v = o[k]
  if (v === null || v === undefined) return null
  if (v !== 'o' && v !== 'x') throw new Malformed(k)
  return v
}
function role(o: Row, k: string): GroupRole {
  const v = o[k]
  if (v !== 'admin' && v !== 'member') throw new Malformed(k)
  return v
}
function visibility(o: Row, k: string): GroupVisibility {
  const v = o[k]
  if (v !== 'private' && v !== 'public') throw new Malformed(k)
  return v
}
export function list(v: unknown): Row[] {
  if (!Array.isArray(v)) throw new Malformed('list')
  return v.map(row)
}

function commitmentOf(o: Row): GroupCommitment {
  return {
    name: str(o, 'commitment_name'),
    icon: str(o, 'commitment_icon'),
    targetPerWeek: num(o, 'target_per_week'),
    requiresPhoto: bool(o, 'requires_photo'),
  }
}

export function personOf(o: Row): GroupPerson {
  return {
    userId: str(o, 'user_id'),
    username: str(o, 'username'),
    displayName: str(o, 'display_name'),
    avatarPath: strOrNull(o, 'avatar_path'),
    avatarPreset: numOrNull(o, 'avatar_preset'),
  }
}

function retoKind(o: Row, k = 'kind'): GroupRetoKind {
  const v = o[k]
  if (v !== 'marca' && v !== 'cantidad') throw new Malformed(k)
  return v
}

function quantityOf(v: unknown): QuantityConfig {
  const o = row(v)
  const unit = str(o, 'unit')
  if (!QUANTITY_UNITS.includes(unit as QuantityUnit)) throw new Malformed('unit')
  const display = str(o, 'display')
  if (display !== 'base' && display !== 'glasses') throw new Malformed('display')
  return {
    unit: unit as QuantityUnit,
    label: strOrNull(o, 'label'),
    target: numeric(o, 'target'),
    step: numeric(o, 'step'),
    display,
    glassMl: numeric(o, 'glassMl'),
  }
}

function nextOf(v: unknown, kind: GroupRetoKind): GroupRetoNext | null {
  if (v === null || v === undefined) return null
  const o = row(v)
  const effectiveFrom = str(o, 'effectiveFrom')
  if (kind === 'marca') {
    const approvals = numOrNull(o, 'approvalsNeeded')
    return {
      kind: 'marca',
      name: str(o, 'name'),
      icon: str(o, 'icon'),
      targetPerWeek: num(o, 'targetPerWeek'),
      requiresPhoto: bool(o, 'requiresPhoto'),
      ...(approvals === null ? {} : { approvalsNeeded: approvals }),
      effectiveFrom,
    }
  }
  return {
    kind: 'cantidad',
    name: str(o, 'name'),
    icon: str(o, 'icon'),
    quantity: quantityOf(o.quantity),
    effectiveFrom,
  }
}

function liveRetoOf(v: unknown): GroupRetoEntry {
  const o = row(v)
  const kind = retoKind(o)
  const id = str(o, 'id')
  const name = str(o, 'name')
  const icon = str(o, 'icon')
  const sortOrder = num(o, 'sortOrder')
  if (kind === 'marca') {
    return {
      id,
      kind,
      name,
      icon,
      targetPerWeek: num(o, 'targetPerWeek'),
      requiresPhoto: bool(o, 'requiresPhoto'),
      approvalsNeeded: num(o, 'approvalsNeeded'),
      sortOrder,
      next: nextOf(o.next, kind),
      archivesFrom: strOrNull(o, 'archivesFrom'),
    }
  }
  return {
    id,
    kind,
    name,
    icon,
    quantity: quantityOf(o.quantity),
    sortOrder,
    next: nextOf(o.next, kind),
    archivesFrom: strOrNull(o, 'archivesFrom'),
  }
}

export function retosOf(v: unknown): GroupRetoEntry[] {
  return list(v).map(liveRetoOf)
}

function idList(v: unknown, key: string): string[] {
  if (!Array.isArray(v)) throw new Malformed(key)
  return v.map((id) => {
    if (typeof id !== 'string') throw new Malformed(key)
    return id
  })
}

function habitIdsOf(o: Row): string[] {
  if (o.my_habit_ids === undefined || o.my_habit_ids === null) {
    const one = strOrNull(o, 'my_habit_id')
    return one === null ? [] : [one]
  }
  return idList(o.my_habit_ids, 'my_habit_ids')
}

function weekRetoOf(v: unknown): GroupWeekReto {
  const o = row(v)
  return {
    retoId: strOrNull(o, 'reto_id'),
    kind: retoKind(o),
    name: str(o, 'name'),
    icon: strOrNull(o, 'icon'),
    targetPerWeek: numOrNull(o, 'target_per_week'),
    requiresPhoto: boolOrNull(o, 'requires_photo'),
    quantityUnit: strOrNull(o, 'quantity_unit'),
    quantityTarget: numericOrNull(o, 'quantity_target'),
  }
}

function weekRowRetoOf(v: unknown): GroupWeekRowReto {
  const o = row(v)
  return {
    retoId: str(o, 'reto_id'),
    kind: retoKind(o),
    name: str(o, 'name'),
    linked: bool(o, 'linked'),
    done: num(o, 'done'),
    target: num(o, 'target'),
    complied: bool(o, 'complied'),
  }
}

// the shared runner ----------------------------------------------------------------------------------------------------

export async function run<T>(
  client: GroupsClient | undefined,
  errorCopy: string,
  call: (c: GroupsClient) => Promise<RpcAnswer<unknown>>,
  map: (data: unknown) => T,
): Promise<GroupLoaded<T>> {
  try {
    const c = client ?? (await createServerClient())
    const { data, error } = await call(c)
    if (error) {
      const code = groupErrorCode(error.message)
      if (isNotFoundCode(code)) return notFound()
      if (code === 'not_authenticated') return { ok: false, error: GROUP_SIGN_IN_COPY }
      return { ok: false, error: errorCopy }
    }
    return { ok: true, data: map(data) }
  } catch (e) {
    if (e instanceof Missing) return notFound()
    return { ok: false, error: errorCopy }
  }
}

// loaders --------------------------------------------------------------------------------------------------------------

/** The caller's groups (`my_groups`): `GroupSummary[]`, one per group the caller belongs to; archived ones included with `archived: true`. */
export function loadMyGroups(client?: GroupsClient): Promise<GroupLoaded<GroupSummary[]>> {
  return run(client, COPY.groups, (c) => rpc.myGroups(c), (data) =>
    list(data).map(
      (o): GroupSummary => ({
        id: str(o, 'id'),
        name: str(o, 'name'),
        icon: str(o, 'icon'),
        color: str(o, 'color'),
        role: role(o, 'role'),
        memberCount: num(o, 'member_count'),
        commitment: commitmentOf(o),
        myHabitId: strOrNull(o, 'my_habit_id'),
        myHabitIds: habitIdsOf(o),
        myDone: num(o, 'my_done'),
        myCounts: bool(o, 'my_counts'),
        compliedCount: num(o, 'complied_count'),
        countedCount: num(o, 'counted_count'),
        streak: num(o, 'streak'),
        archived: bool(o, 'archived'),
        retos: retosOf(o.retos),
        alDiaCount: num(o, 'al_dia_count'),
      }),
    ),
  )
}

/** One group (`group_detail`): `GroupDetail`, with `pendingCommitment` null unless an admin scheduled a change. `notFound` for a stranger. */
export function loadGroupDetail(groupId: string, client?: GroupsClient): Promise<GroupLoaded<GroupDetail>> {
  if (!isUuid(groupId)) return Promise.resolve(notFound())
  return run(client, COPY.group, (c) => rpc.groupDetail(c, groupId), (data) => {
    const rows = list(data)
    if (rows.length === 0) throw new Missing()
    const o = row(rows[0])
    const nextName = strOrNull(o, 'next_commitment_name')
    const nextFrom = strOrNull(o, 'next_effective_from')
    let pending: GroupDetail['pendingCommitment'] = null
    if (nextName !== null || nextFrom !== null) {
      const icon = strOrNull(o, 'next_commitment_icon')
      const target = numOrNull(o, 'next_target_per_week')
      const photo = boolOrNull(o, 'next_requires_photo')
      // a pending change is all-or-nothing: a half-filled one cannot be trusted
      if (nextName === null || nextFrom === null || icon === null || target === null || photo === null) throw new Malformed('next')
      pending = { name: nextName, icon, targetPerWeek: target, requiresPhoto: photo, effectiveFrom: nextFrom }
    }
    return {
      id: str(o, 'id'),
      name: str(o, 'name'),
      icon: str(o, 'icon'),
      color: str(o, 'color'),
      description: strOrNull(o, 'description'),
      commitment: commitmentOf(o),
      pendingCommitment: pending,
      role: role(o, 'my_role'),
      myHabitId: strOrNull(o, 'my_habit_id'),
      streak: num(o, 'streak'),
      memberCount: num(o, 'member_count'),
      archived: strOrNull(o, 'archived_at') !== null,
      retos: retosOf(o.retos),
      pendingLinks: idList(o.pending_links, 'pending_links'),
      visibility: visibility(o, 'visibility'),
    }
  })
}

function publicPreviewOf(o: Row): GroupPublicPreview {
  return {
    id: str(o, 'id'),
    name: str(o, 'name'),
    icon: str(o, 'icon'),
    color: str(o, 'color'),
    description: strOrNull(o, 'description'),
    retos: retosOf(o.retos),
    memberCount: num(o, 'member_count'),
    full: bool(o, 'full'),
  }
}

/** Public groups for the signed-in explore list. A failed call is an error, never an empty list. */
export function loadExploreGroups(
  query: string | null = null,
  offset: number = 0,
  limit: number = EXPLORE_PAGE_SIZE,
  client?: GroupsClient,
): Promise<GroupLoaded<{ groups: GroupPublicPreview[]; hasMore: boolean }>> {
  const size = Math.min(50, Math.max(1, Math.trunc(Number.isFinite(limit) ? limit : EXPLORE_PAGE_SIZE)))
  const from = Math.min(1000, Math.max(0, Math.trunc(Number.isFinite(offset) ? offset : 0)))
  const q = typeof query === 'string' && query.trim() !== '' ? query.trim() : null
  const ask = Math.min(50, size + 1)
  return run(client, COPY.explore, (c) => rpc.exploreGroups(c, q, ask, from), (data) => {
    const rows = list(data).map(publicPreviewOf)
    return { groups: rows.slice(0, size), hasMore: rows.length > size }
  })
}

/** Signed-in preview of a public group. Private, archived or missing is not-found. */
export function loadPublicPreview(groupId: string, client?: GroupsClient): Promise<GroupLoaded<GroupPublicPreview>> {
  if (!isUuid(groupId)) return Promise.resolve(notFound())
  return run(client, COPY.preview, (c) => rpc.groupPublicPreview(c, groupId), (data) => {
    const rows = list(data)
    if (rows.length === 0) throw new Missing()
    return publicPreviewOf(row(rows[0]))
  })
}

/** The week's board (`group_board`): `GroupBoardRow[]`, one per linked member per live reto, in the order the database returns. */
export function loadGroupBoard(groupId: string, client?: GroupsClient): Promise<GroupLoaded<GroupBoardRow[]>> {
  if (!isUuid(groupId)) return Promise.resolve(notFound())
  return run(client, COPY.board, (c) => rpc.groupBoard(c, groupId), (data) =>
    list(data).map(
      (o): GroupBoardRow => ({
        ...personOf(o),
        role: role(o, 'role'),
        joinedOn: str(o, 'joined_on'),
        counts: bool(o, 'counts'),
        done: numeric(o, 'done'),
        target: numeric(o, 'target'),
        retoId: str(o, 'reto_id'),
        kind: retoKind(o),
      }),
    ),
  )
}

/**
 * One page of the wall (`group_wall`), newest first: `GroupWallPage` = `{ items, next }`. `next` is the cursor for the following
 * page, or null when this was the last. Pass the `next` of the previous page as `cursor`. Default page size 20 (at most 49).
 */
export function loadGroupWall(
  groupId: string,
  cursor: GroupWallCursor | null = null,
  pageSize: number = WALL_PAGE_SIZE,
  client?: GroupsClient,
): Promise<GroupLoaded<GroupWallPage>> {
  if (!isUuid(groupId)) return Promise.resolve(notFound())
  const size = Math.min(WALL_MAX_PAGE, Math.max(1, Math.trunc(Number.isFinite(pageSize) ? pageSize : WALL_PAGE_SIZE)))
  return run(client, COPY.wall, (c) => rpc.groupWall(c, groupId, cursor, size + 1), (data) => {
    const rows = list(data)
    const items = rows.slice(0, size).map(
      (o): GroupWallItem => ({
        ...personOf(o),
        checkinId: str(o, 'checkin_id'),
        localDate: str(o, 'local_date'),
        photoPath: strOrNull(o, 'photo_path'),
        createdAt: str(o, 'created_at'),
        retoId: str(o, 'reto_id'),
        kind: retoKind(o),
        amount: numericOrNull(o, 'amount'),
        unit: strOrNull(o, 'unit'),
        oCount: num(o, 'o_count'),
        xCount: num(o, 'x_count'),
        myVote: voteOrNull(o, 'my_vote'),
        approvalsNeeded: numOrNull(o, 'approvals_needed'),
        photoCounts: bool(o, 'photo_counts'),
      }),
    )
    const last = items[items.length - 1]
    return { items, next: rows.length > size && last ? { before: last.createdAt, beforeId: last.checkinId } : null }
  })
}

/** Closed weeks (`group_history`), newest first: `GroupWeek[]` (default the last 12). `myComplied` is null when the caller was not counted. */
export function loadGroupHistory(
  groupId: string,
  limit: number = HISTORY_DEFAULT,
  client?: GroupsClient,
): Promise<GroupLoaded<GroupWeek[]>> {
  if (!isUuid(groupId)) return Promise.resolve(notFound())
  return run(client, COPY.history, (c) => rpc.groupHistory(c, groupId, limit), (data) =>
    list(data).map(
      (o): GroupWeek => ({
        weekStart: str(o, 'week_start'),
        targetPerWeek: num(o, 'target_per_week'),
        requiresPhoto: bool(o, 'requires_photo'),
        membersCounted: num(o, 'members_counted'),
        membersComplied: num(o, 'members_complied'),
        myComplied: boolOrNull(o, 'my_complied'),
        retos: list(o.retos).map(weekRetoOf),
      }),
    ),
  )
}

/** Who complied in one closed week (`group_week_detail`): `GroupWeekRow[]`. A `weekStart` that is not a real date is refused without a call. */
export function loadGroupWeek(
  groupId: string,
  weekStart: string,
  client?: GroupsClient,
): Promise<GroupLoaded<GroupWeekRow[]>> {
  if (!isUuid(groupId)) return Promise.resolve(notFound())
  if (!isLocalDate(weekStart)) return Promise.resolve({ ok: false, error: COPY.week })
  return run(client, COPY.week, (c) => rpc.groupWeekDetail(c, groupId, weekStart), (data) =>
    list(data).map(
      (o): GroupWeekRow => ({
        ...personOf(o),
        done: num(o, 'done'),
        target: num(o, 'target'),
        complied: bool(o, 'complied'),
        retos: list(o.retos).map(weekRowRetoOf),
      }),
    ),
  )
}
