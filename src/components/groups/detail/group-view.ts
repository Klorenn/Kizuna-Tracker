/**
 * Pure helpers of the group detail views (no React, no Next, no I/O), shared with the native app: board order and
 * compliance, wall paging, clipboard, local validation and labels.
 */
import { addDays } from "@/domain/dates";
import { HABIT_ICONS, type IconKey } from "@/domain/presets";
import { dayMonthLabel } from "@/lib/challenge-view";
import { feedDayLabel } from "@/lib/feed";
import {
  GROUP_LIMITS,
  type GroupActions,
  type GroupBoardRow,
  type GroupDetail,
  type GroupRole,
  type GroupCommitment,
  type GroupDate,
  type GroupRetoEntry,
  type GroupRetoHabitChoice,
  type GroupWallCursor,
  type GroupWallItem,
  type GroupWallPage,
} from "@/lib/groups-contract";
import { unitWord } from "../list/format";

/* ---------------------------------- board ---------------------------------- */

/** A counted member whose week is done. */
export const isComplied = (r: Pick<GroupBoardRow, "counts" | "done" | "target">): boolean =>
  r.counts && r.done >= r.target;

/** One row per person: the board now carries one row per linked reto. */
export function uniqueMembers(rows: readonly GroupBoardRow[]): GroupBoardRow[] {
  const seen = new Set<string>();
  const out: GroupBoardRow[] = [];
  for (const r of rows) {
    if (seen.has(r.userId)) continue;
    seen.add(r.userId);
    out.push(r);
  }
  return out;
}

/** "Cumplen N de M": M counts only the members whose week already counts. Several retos: a person counts once. */
export function complianceOf(rows: readonly GroupBoardRow[]): { complied: number; counted: number } {
  const byUser = new Map<string, GroupBoardRow[]>();
  for (const r of rows) {
    const list = byUser.get(r.userId);
    if (list) list.push(r);
    else byUser.set(r.userId, [r]);
  }
  let complied = 0;
  let counted = 0;
  for (const list of byUser.values()) {
    const live = list.filter((r) => r.counts);
    if (live.length === 0) continue;
    counted += 1;
    if (live.every(isComplied)) complied += 1;
  }
  return { complied, counted };
}

const progress = (r: GroupBoardRow) => (r.target > 0 ? Math.min(r.done, r.target) / r.target : 0);

/** Progress first (done over target), then name. Marca members who start next Monday go last. Cantidad is today's progress. */
export function sortBoard(rows: readonly GroupBoardRow[]): GroupBoardRow[] {
  const countsNow = (r: GroupBoardRow) => r.counts || r.kind === "cantidad";
  return [...rows].sort(
    (a, b) =>
      Number(countsNow(b)) - Number(countsNow(a)) ||
      progress(b) - progress(a) ||
      b.done - a.done ||
      a.displayName.localeCompare(b.displayName, "es", { sensitivity: "base" }) ||
      a.userId.localeCompare(b.userId),
  );
}

/* ----------------------------------- wall ----------------------------------- */

export type WallState = { pages: GroupWallItem[][]; next: GroupWallCursor | null; error: string | null };

export const initialWall = (page: GroupWallPage): WallState => ({
  pages: page.items.length > 0 ? [page.items] : [],
  next: page.next,
  error: null,
});

/** Appends a page, dropping check-ins already on screen (by `checkinId`); a page with nothing new adds no chunk. */
export function appendWallPage(state: WallState, page: GroupWallPage): WallState {
  const seen = new Set(state.pages.flatMap((p) => p.map((i) => i.checkinId)));
  const fresh = page.items.filter((i) => !seen.has(i.checkinId));
  return { pages: fresh.length > 0 ? [...state.pages, fresh] : state.pages, next: page.next, error: null };
}

/* -------------------------------- clipboard -------------------------------- */

export type CopyOutcome = "copied" | "unavailable";

/** Copies a link; a missing, blocked or throwing clipboard is "unavailable", never an exception. */
export async function copyLink(
  url: string,
  clipboard: { writeText: (text: string) => Promise<void> } | undefined,
): Promise<CopyOutcome> {
  if (!clipboard) return "unavailable";
  try {
    await clipboard.writeText(url);
    return "copied";
  } catch {
    return "unavailable";
  }
}

/* ------------------------------ validation, labels ------------------------------ */

export type GroupEditFields = { name: string; icon: string; color: string; description: string };

export function validateEdit(f: GroupEditFields): string | null {
  const name = f.name.trim();
  if (name.length < GROUP_LIMITS.nameMin || name.length > GROUP_LIMITS.nameMax)
    return `El nombre debe tener entre ${GROUP_LIMITS.nameMin} y ${GROUP_LIMITS.nameMax} letras.`;
  if (f.description.trim().length > GROUP_LIMITS.descriptionMax)
    return `La descripción puede tener hasta ${GROUP_LIMITS.descriptionMax} caracteres.`;
  return null;
}

export function validateCommitment(c: GroupCommitment): string | null {
  const name = c.name.trim();
  if (name.length === 0) return "Escribe el compromiso del grupo.";
  if (name.length > GROUP_LIMITS.commitmentMax)
    return `El compromiso puede tener hasta ${GROUP_LIMITS.commitmentMax} caracteres.`;
  if (!Number.isInteger(c.targetPerWeek) || c.targetPerWeek < GROUP_LIMITS.targetMin || c.targetPerWeek > GROUP_LIMITS.targetMax)
    return `Elige entre ${GROUP_LIMITS.targetMin} y ${GROUP_LIMITS.targetMax} veces por semana.`;
  return null;
}

/** "16 nov al 22 nov": a closed week, Monday to Sunday. */
export function weekRange(weekStart: GroupDate): string {
  return `${dayMonthLabel(weekStart)} al ${dayMonthLabel(addDays(weekStart, 6))}`;
}

/** "Jue 31 dic": a day label that never says "Hoy" or "Ayer" (used until the viewer's date is known). */
export function plainDayLabel(date: GroupDate): string {
  // a reference day in the same year and never adjacent to `date`, so no relative word and no year suffix
  const y = date.slice(0, 4);
  return feedDayLabel(date, date.slice(5, 7) === "06" ? `${y}-01-01` : `${y}-06-15`);
}

export function isIconKey(value: string): value is IconKey {
  return (HABIT_ICONS as readonly string[]).includes(value);
}

/** The contract carries icons as strings: anything unknown renders as the people icon. */
export const iconKeyOf = (value: string): IconKey => (isIconKey(value) ? value : "users");

/* ---------------------- what the server accepted, shown at once ---------------------- */

/**
 * The view keeps what an admin just changed (edit, commitment, archive, removal, role) on top of
 * the props, so the screen is right before the page is refreshed. A new `detail` or `board` from
 * the page replaces it.
 */
export type Overlay = {
  fields?: GroupEditFields;
  pending?: GroupDetail["pendingCommitment"];
  archived: boolean;
  removed: string[];
  roles: Record<string, GroupRole>;
};

export const EMPTY_OVERLAY: Overlay = { archived: false, removed: [], roles: {} };

export function applyDetail(detail: GroupDetail, o: Overlay): GroupDetail {
  if (o === EMPTY_OVERLAY) return detail;
  return {
    ...detail,
    ...(o.fields ? { ...o.fields, description: o.fields.description.trim() || null } : {}),
    ...(o.pending !== undefined ? { pendingCommitment: o.pending } : {}),
    archived: detail.archived || o.archived,
    memberCount: Math.max(0, detail.memberCount - o.removed.length),
  };
}

export function applyMembers(rows: GroupBoardRow[] | null, o: Overlay): GroupBoardRow[] | null {
  if (!rows || o === EMPTY_OVERLAY) return rows;
  if (o.removed.length === 0 && Object.keys(o.roles).length === 0) return rows;
  return rows
    .filter((r) => !o.removed.includes(r.userId))
    .map((r) => (o.roles[r.userId] && o.roles[r.userId] !== r.role ? { ...r, role: o.roles[r.userId] } : r));
}

/** Links each pending reto, skipping ids that already succeeded so a retry does not hit habit_in_group. */
export async function linkPendingRetos(
  groupId: string,
  links: readonly GroupRetoHabitChoice[],
  already: ReadonlySet<string>,
  linkReto: GroupActions["linkReto"],
): Promise<{ ok: true; linked: string[] } | { ok: false; error: string; linked: string[] }> {
  const linked = [...already];
  for (const link of links) {
    if (linked.includes(link.retoId)) continue;
    const r = await linkReto(groupId, link.retoId, link.habit);
    if (!r.ok) return { ok: false, error: r.error, linked };
    linked.push(link.retoId);
  }
  return { ok: true, linked };
}

/* --------------------------------- amounts and photos --------------------------------- */

/** The unit of a cantidad row of the board ("pasos"), or "" when the reto is gone. */
export function cantidadUnit(row: GroupBoardRow, retos: readonly GroupRetoEntry[] | undefined): string {
  const reto = retos?.find((r) => r.id === row.retoId);
  return reto?.kind === "cantidad" ? unitWord(reto.quantity.unit, row.target, reto.quantity.label) : "";
}

/** "250 ml": what a cantidad check-in added. */
export function cantidadAmount(item: GroupWallItem, retos: readonly GroupRetoEntry[] | undefined): string {
  if (item.amount === null) return "";
  const reto = retos?.find((r) => r.id === item.retoId);
  const label = reto?.kind === "cantidad" ? reto.quantity.label : null;
  const unit = item.unit ? unitWord(item.unit, item.amount, label) : "";
  return unit ? `${item.amount} ${unit}` : String(item.amount);
}

/** A photo reto row: the photo is there, approvals are known, and the photo either still needs votes or already has some. */
export function showsPhotoVotes(item: GroupWallItem): boolean {
  return (
    item.kind === "marca" &&
    Boolean(item.photoPath) &&
    item.approvalsNeeded !== null &&
    (!item.photoCounts || item.oCount > 0 || item.xCount > 0)
  );
}
