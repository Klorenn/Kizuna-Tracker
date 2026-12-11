export type DeletableTable =
  | 'workout_sets'
  | 'workout_sessions'
  | 'workout_routines'
  | 'reading_entries'
  | 'books'
  | 'exercises'
  | 'pomodoro_blocks'
  | 'time_entries'
  | 'watch_entries'
  | 'media_items'
  | 'quantity_entries'
  | 'cardio_entries'
  | 'body_weights'
  | 'goals'
  | 'checkin_items'
  | 'checkins'
  | 'habit_items'
  | 'habits'

/** Children first: sets before sessions, entries before books, sets and routines (their exercise rows cascade) before exercises; then the older tables. */
export const DELETE_ORDER: readonly DeletableTable[] = [
  'workout_sets',
  'workout_sessions',
  'workout_routines',
  'reading_entries',
  'books',
  'exercises',
  'pomodoro_blocks',
  'time_entries',
  'watch_entries',
  'media_items',
  'quantity_entries',
  'cardio_entries',
  'body_weights',
  'goals',
  'checkin_items',
  'checkins',
  'habit_items',
  'habits',
]

export interface DeleteAccountDeps {
  /** Object paths (full, bucket-relative) under `prefix` in `bucket`; non-recursive like Storage's list. */
  listObjects(bucket: string, prefix: string): Promise<string[]>
  removeObjects(bucket: string, paths: string[]): Promise<void>
  /** Deletes the user's rows. The adapter keeps whatever a challenge still references (see delete-account-deps). */
  deleteRows(table: DeletableTable, userId: string): Promise<void>
  /** Cancels proposed and active challenges (a DB trigger stamps cancelled_at; ended periods still bill). */
  cancelChallenges(userId: string): Promise<void>
  /** Friendships, invites, notifications, push subscriptions, and widget tokens and pairing codes (a soft delete never fires the FK cascade). */
  purgeSocial(userId: string): Promise<void>
  scrubProfile(
    userId: string,
    patch: {
      username: string
      first_name: string
      last_name: string
      birth_date: null
      avatar_path: null
      /** Private body height. */
      height_cm: null
      deleted_at: string
    },
  ): Promise<void>
  /** Signs the user out everywhere (global scope). Best effort: the ban below also stops refreshes. */
  revokeSessions(userId: string): Promise<void>
  /** Blocks login, frees the email and clears every signup metadata key. */
  banAndFreeEmail(userId: string, freedEmail: string): Promise<void>
}

/**
 * Soft delete: scrubs personal data, blocks login and frees the email. Debts are never
 * touched, so they survive and show "Cuenta eliminada". Blocking login goes last: until
 * then a retry is still possible (every step is idempotent).
 *
 * The data-removal steps are best-effort-collected: one failing table or bucket (drift between
 * code and the deployed schema) must not abort the whole deletion and leave the account alive
 * but half-stripped. Every removal is still attempted; scrub + revoke + ban always run, and any
 * collected failure is logged after the account is already dead.
 */
export async function deleteAccountWith(deps: DeleteAccountDeps, userId: string, now: Date): Promise<void> {
  const failures: unknown[] = []
  const attempt = async (step: () => Promise<unknown>): Promise<void> => {
    try {
      await step()
    } catch (e) {
      failures.push(e)
    }
  }

  await attempt(async () => {
    const proofs = [
      ...(await deps.listObjects('proofs', userId)),
      ...(await deps.listObjects('proofs', `${userId}/items`)),
    ]
    if (proofs.length > 0) await deps.removeObjects('proofs', proofs)
  })
  await attempt(() => deps.removeObjects('avatars', [`${userId}.jpg`]))

  await attempt(() => deps.cancelChallenges(userId))
  for (const table of DELETE_ORDER) {
    await attempt(() => deps.deleteRows(table, userId))
  }
  await attempt(() => deps.purgeSocial(userId))
  await deps.scrubProfile(userId, {
    // `deleted_` + 12 hex chars = 20, the username limit; re-running writes the same value
    username: `deleted_${userId.replace(/-/g, '').slice(0, 12)}`,
    first_name: 'Cuenta',
    last_name: 'eliminada',
    birth_date: null,
    avatar_path: null,
    height_cm: null,
    deleted_at: now.toISOString(),
  })
  await deps.revokeSessions(userId)
  await deps.banAndFreeEmail(userId, `deleted-${userId}@invalid.kizuna`)
  if (failures.length > 0) {
    console.error(`deleteAccountWith: ${failures.length} removal step(s) failed for ${userId} (account already scrubbed and banned)`, failures)
  }
}
