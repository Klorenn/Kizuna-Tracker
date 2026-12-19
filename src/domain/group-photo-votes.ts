/** Pure helpers of group photo O/X votes. No React, no I/O. */

export const PHOTO_VOTE_WINDOW_MS = 24 * 3600_000;

export type PhotoVote = "o" | "x";

/**
 * Whether a photo counts, and how many O votes are still missing.
 * `windowOpen` and `isOwner` do not change the count: a photo counts when O votes reach the minimum.
 */
export function photoVoteState({
  oCount,
  approvalsNeeded,
}: {
  oCount: number;
  approvalsNeeded: number;
  windowOpen: boolean;
  isOwner: boolean;
}): { counts: boolean; missing: number } {
  const needed = Number.isFinite(approvalsNeeded) ? Math.max(0, Math.trunc(approvalsNeeded)) : 0;
  const votes = Number.isFinite(oCount) ? Math.max(0, Math.trunc(oCount)) : 0;
  const missing = Math.max(0, needed - votes);
  return { counts: needed > 0 && votes >= needed, missing };
}

/** "Faltan 1 aprobación" / "Faltan N aprobaciones". */
export function faltanAprobacionesCopy(missing: number): string {
  return missing === 1 ? "Faltan 1 aprobación" : `Faltan ${missing} aprobaciones`;
}

/** The 24-hour vote window is open while `now` is less than 24 hours after the upload. */
export function photoVoteWindowOpen(createdAt: string, now: number): boolean {
  const created = Date.parse(createdAt);
  return Number.isFinite(created) && now - created < PHOTO_VOTE_WINDOW_MS;
}
