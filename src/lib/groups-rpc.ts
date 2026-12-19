import type { GroupCommitment, GroupReto, GroupWallCursor } from '@/lib/groups-contract'
import type { Database, Json } from '@/lib/supabase/database.types'

/**
 * The single seam over the Grupos RPCs (migrations 0023 and 0024, generated types). Nothing else in the app calls `supabase.rpc` for groups. The function names and argument names are
 * checked against the generated types; the rows are those types with the nullability the database really has
 * (the generator marks every column non-null) and `role` narrowed.
 *
 * Every function returns the raw `{ data, error }` untouched: mapping rows and errors is the caller's job.
 */

export type RpcError = { message: string; code?: string; details?: string; hint?: string }
export type RpcAnswer<T> = { data: T | null; error: RpcError | null }

/** Any Supabase client (the caller's session, or the service role in the cron route and the invitation module only). */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type GroupsClient = { rpc: (...args: any[]) => unknown }

type Fns = Database['public']['Functions']
type Row<F extends keyof Fns> = Fns[F]['Returns'] extends (infer R)[] ? R : never
type Nullable<T, K extends keyof T> = Omit<T, K> & { [P in K]: T[P] | null }

export type GroupRoleValue = 'admin' | 'member'

export type MyGroupRow = Omit<Row<'my_groups'>, 'role'> & { role: GroupRoleValue }

export type GroupDetailRow = Nullable<
  Omit<Row<'group_detail'>, 'my_role'> & { my_role: GroupRoleValue },
  | 'description'
  | 'archived_at'
  | 'next_commitment_name'
  | 'next_commitment_icon'
  | 'next_target_per_week'
  | 'next_requires_photo'
  | 'next_effective_from'
>

export type GroupBoardDbRow = Nullable<Omit<Row<'group_board'>, 'role'> & { role: GroupRoleValue }, 'avatar_path' | 'avatar_preset'>
export type GroupWallDbRow = Nullable<
  Row<'group_wall'>,
  'avatar_path' | 'avatar_preset' | 'photo_path' | 'amount' | 'unit' | 'my_vote' | 'approvals_needed'
>
export type GroupHistoryDbRow = Nullable<Row<'group_history'>, 'my_complied'>
export type GroupWeekDetailDbRow = Nullable<Row<'group_week_detail'>, 'avatar_path' | 'avatar_preset'>

/** What each read answers; any other function answers what the generated types say. */
type Answers = {
  my_groups: MyGroupRow[]
  group_detail: GroupDetailRow[]
  group_board: GroupBoardDbRow[]
  group_wall: GroupWallDbRow[]
  group_history: GroupHistoryDbRow[]
  group_week_detail: GroupWeekDetailDbRow[]
  /** NULL (no exception) for an unknown, malformed, expired, used-up, archived or removed-before code (0024). */
  join_group: string | null
  /** NULL (no exception) for a missing, private or archived group. */
  join_public_group: string | null
  group_invite_preview_for: InvitePreviewForRow | null
}
type Answer<F extends keyof Fns> = F extends keyof Answers ? Answers[F] : Fns[F]['Returns']
/** The generated argument names and types; any argument may be null (the generator marks them all non-null). */
type ArgsOf<F extends keyof Fns> = Fns[F]['Args'] extends never ? undefined : { [K in keyof Fns[F]['Args']]: Fns[F]['Args'][K] | null }

type Query<T> = PromiseLike<RpcAnswer<T>> & { abortSignal?: (s: AbortSignal) => unknown }

async function call<F extends keyof Fns>(
  client: GroupsClient,
  fn: F,
  args?: ArgsOf<F>,
  signal?: AbortSignal,
): Promise<RpcAnswer<Answer<F>>> {
  return callLoose<Answer<F>>(client, fn, args as Record<string, unknown> | undefined, signal)
}

/** For the functions the generated types do not know yet. */
export async function callLoose<T>(
  client: GroupsClient,
  fn: string,
  args?: Record<string, unknown>,
  signal?: AbortSignal,
): Promise<RpcAnswer<T>> {
  const rpc = client.rpc as (fn: string, args?: Record<string, unknown>) => Query<T>
  const query = args === undefined ? rpc.call(client, fn) : rpc.call(client, fn, args)
  // supabase-js builders abort through `.abortSignal()`; it returns the same builder
  if (signal && typeof query.abortSignal === 'function') query.abortSignal(signal)
  return query
}

export type CreateGroupArgs = {
  name: string
  icon: string
  color: string
  /** Null when the description is empty. */
  description: string | null
  reto: GroupReto
  habitId: string
}

export type GroupRetoLink = { reto_id: string; habit_id: string }

export type GroupFieldsArgs = { name: string; icon: string; color: string; description: string | null }

// writes ---------------------------------------------------------------------------------------------------------------

export const createGroup = (c: GroupsClient, a: CreateGroupArgs) =>
  call(c, 'create_group', {
    p_name: a.name,
    p_icon: a.icon,
    p_color: a.color,
    p_description: a.description,
    p_reto: a.reto as unknown as Json,
    p_habit_id: a.habitId,
  })

export const updateGroup = (c: GroupsClient, groupId: string, f: GroupFieldsArgs) =>
  call(c, 'update_group', {
    p_group_id: groupId,
    p_name: f.name,
    p_icon: f.icon,
    p_color: f.color,
    p_description: f.description,
  })

/** Resolves the Monday the change takes effect (a "YYYY-MM-DD" string). */
export const setGroupCommitment = (c: GroupsClient, groupId: string, k: GroupCommitment) =>
  call(c, 'set_group_commitment', {
    p_group_id: groupId,
    p_commitment_name: k.name,
    p_commitment_icon: k.icon,
    p_target_per_week: k.targetPerWeek,
    p_requires_photo: k.requiresPhoto,
  })

export const archiveGroup = (c: GroupsClient, groupId: string) => call(c, 'archive_group', { p_group_id: groupId })

export const createGroupInvite = (c: GroupsClient, groupId: string) =>
  call(c, 'create_group_invite', { p_group_id: groupId })

export const joinGroup = (c: GroupsClient, code: string, links: GroupRetoLink[]) =>
  call(c, 'join_group', { p_code: code, p_links: links as unknown as Json })

export const joinPublicGroup = (c: GroupsClient, groupId: string, links: GroupRetoLink[]) =>
  call(c, 'join_public_group', { p_group_id: groupId, p_links: links as unknown as Json })

export const setGroupVisibility = (c: GroupsClient, groupId: string, visibility: string) =>
  call(c, 'set_group_visibility', { p_group_id: groupId, p_visibility: visibility })

export const addGroupReto = (c: GroupsClient, groupId: string, reto: GroupReto) =>
  call(c, 'add_group_reto', { p_group_id: groupId, p_reto: reto as unknown as Json })

/** Resolves the Monday the change takes effect (a "YYYY-MM-DD" string). */
export const setGroupReto = (c: GroupsClient, retoId: string, reto: GroupReto) =>
  call(c, 'set_group_reto', { p_reto_id: retoId, p_reto: reto as unknown as Json })

/** Resolves the Monday the archive takes effect (a "YYYY-MM-DD" string). */
export const archiveGroupReto = (c: GroupsClient, retoId: string) =>
  call(c, 'archive_group_reto', { p_reto_id: retoId })

export const linkGroupReto = (c: GroupsClient, retoId: string, habitId: string) =>
  call(c, 'link_group_reto', { p_reto_id: retoId, p_habit_id: habitId })

export const leaveGroup = (c: GroupsClient, groupId: string) => call(c, 'leave_group', { p_group_id: groupId })

export const removeGroupMember = (c: GroupsClient, groupId: string, userId: string) =>
  call(c, 'remove_group_member', { p_group_id: groupId, p_user_id: userId })

export const setGroupAdmin = (c: GroupsClient, groupId: string, userId: string, admin: boolean) =>
  call(c, 'set_group_admin', { p_group_id: groupId, p_user_id: userId, p_admin: admin })

export const voteGroupPhoto = (c: GroupsClient, groupId: string, checkinId: string, vote: string) =>
  call(c, 'vote_group_photo', { p_group_id: groupId, p_checkin_id: checkinId, p_vote: vote })

// reads ----------------------------------------------------------------------------------------------------------------

export const myGroups = (c: GroupsClient) => call(c, 'my_groups')

/** `group_detail` returns a set with one row (none for a stranger). */
export const groupDetail = (c: GroupsClient, groupId: string) =>
  call(c, 'group_detail', { p_group_id: groupId })

export const exploreGroups = (c: GroupsClient, query: string | null, limit: number, offset: number) =>
  call(c, 'explore_groups', { p_query: query, p_limit: limit, p_offset: offset })

export const groupPublicPreview = (c: GroupsClient, groupId: string) =>
  call(c, 'group_public_preview', { p_group_id: groupId })

export const groupBoard = (c: GroupsClient, groupId: string) =>
  call(c, 'group_board', { p_group_id: groupId })

export const groupWall = (c: GroupsClient, groupId: string, cursor: GroupWallCursor | null, limit: number) =>
  call(c, 'group_wall', {
    p_group_id: groupId,
    p_before: cursor ? cursor.before : null,
    p_before_id: cursor ? cursor.beforeId : null,
    p_limit: limit,
  })

export const groupHistory = (c: GroupsClient, groupId: string, limit: number) =>
  call(c, 'group_history', { p_group_id: groupId, p_limit: limit })

export const groupWeekDetail = (c: GroupsClient, groupId: string, weekStart: string) =>
  call(c, 'group_week_detail', { p_group_id: groupId, p_week_start: weekStart })

// cron (service role only) ---------------------------------------------------------------------------------------------

/** Number of weeks closed. Only the cron route calls this, and only with the service role. */
export const closeDueGroupWeeks = (c: GroupsClient, signal?: AbortSignal) =>
  call(c, 'close_due_group_weeks', undefined, signal)

/** "function ... does not exist": the migration is not in this database yet (PostgREST PGRST202 or Postgres 42883). */
export function isMissingFunction(error: { message?: string; code?: string } | null | undefined): boolean {
  if (!error) return false
  if (error.code === 'PGRST202' || error.code === '42883') return true
  return /function .* does not exist|could not find the function/i.test(error.message ?? '')
}

// 0024 (service role only) ---------------------------------------------------------------------------------------------

/** What `group_invite_preview_for` answers (the generated type says Json): the nine preview keys, plus `member` and `group_id` only for an active member. */
export type InvitePreviewForRow = {
  name: string
  icon: string
  color: string
  commitment_name: string
  commitment_icon: string
  target_per_week: number
  requires_photo: boolean
  member_count: number
  full: boolean
  retos?: unknown
  member?: boolean
  group_id?: string
}

/** The preview of an invitation. Callable ONLY with the service role. `viewer` is the signed-in person's id from the session, never from the request. Null for a code that does not work. */
export const groupInvitePreviewFor = (c: GroupsClient, code: string, viewer: string | null) =>
  call(c, 'group_invite_preview_for', { p_code: code, p_viewer: viewer })