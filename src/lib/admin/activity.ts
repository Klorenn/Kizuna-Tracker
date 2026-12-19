import { formatCLP } from "@/domain/ledger";
import type { Tone } from "@/lib/admin/view";

/** Pure mappers for the admin user detail: check-ins, retos and groups. The page reads; these only shape rows. */

const GONE_HABIT = "Hábito eliminado";

export const CHECKIN_PAGE_SIZE = 30;
const MAX_CHECKIN_PAGE = 50;

/** ?checkins=N -> page 1..50 (default 1). */
export function checkinPage(v: unknown): number {
  const raw = Array.isArray(v) ? v[0] : v;
  if (typeof raw !== "string" || !/^\d+$/.test(raw)) return 1;
  return Math.min(Math.max(Number(raw), 1), MAX_CHECKIN_PAGE);
}

export type CheckinRow = {
  id: string;
  local_date: string;
  habit_id: string;
  photo_path: string | null;
  rejected_at: string | null;
  reject_reason: string | null;
  habits: { name: string } | null;
};
/** A step (checkin_items) of a multi-step habit; it belongs to the check-in with the same habit and day. */
export type StepRow = { habit_id: string; local_date: string; photo_path: string | null };

export type AdminCheckin = {
  id: string;
  date: string;
  habitName: string;
  photo: string | null;
  steps: string[];
  rejected: boolean;
  rejectReason: string | null;
  /** True when the check-in or a same-day step has a proof photo, even if signing failed. */
  hasPhoto: boolean;
};

const dayKey = (habitId: string, date: string) => `${habitId}|${date}`;

function stepsByDay(checkins: readonly CheckinRow[], steps: readonly StepRow[]): Map<string, string[]> {
  const wanted = new Set(checkins.map((c) => dayKey(c.habit_id, c.local_date)));
  const out = new Map<string, string[]>();
  for (const s of steps) {
    const k = dayKey(s.habit_id, s.local_date);
    if (!s.photo_path || !wanted.has(k)) continue;
    out.set(k, [...(out.get(k) ?? []), s.photo_path]);
  }
  return out;
}

/** Every proof path to sign for the listed check-ins (their own photo and their steps'), unique, in order. */
export function checkinPhotoPaths(checkins: readonly CheckinRow[], steps: readonly StepRow[]): string[] {
  const byDay = stepsByDay(checkins, steps);
  const paths: string[] = [];
  for (const c of checkins) {
    if (c.photo_path) paths.push(c.photo_path);
    paths.push(...(byDay.get(dayKey(c.habit_id, c.local_date)) ?? []));
  }
  return [...new Set(paths)];
}

/** Rows -> display items. Photos that could not be signed are left out rather than shown broken. */
export function mapCheckins(checkins: readonly CheckinRow[], steps: readonly StepRow[], signed: Record<string, string>): AdminCheckin[] {
  const byDay = stepsByDay(checkins, steps);
  return checkins.map((c) => ({
    id: c.id,
    date: c.local_date,
    habitName: c.habits?.name ?? GONE_HABIT,
    photo: c.photo_path ? (signed[c.photo_path] ?? null) : null,
    steps: (byDay.get(dayKey(c.habit_id, c.local_date)) ?? []).flatMap((p) => (signed[p] ? [signed[p]] : [])),
    rejected: c.rejected_at !== null,
    rejectReason: c.reject_reason,
    hasPhoto: Boolean(c.photo_path) || (byDay.get(dayKey(c.habit_id, c.local_date)) ?? []).length > 0,
  }));
}

export type HabitTotal = { id: string; name: string; count: number; archived: boolean };

/** Check-ins per habit, most first. */
export function habitTotals(
  habits: readonly { id: string; name: string; archived_at: string | null; checkins: { count: number }[] | null }[],
): HabitTotal[] {
  return habits
    .map((h) => ({ id: h.id, name: h.name, count: h.checkins?.[0]?.count ?? 0, archived: h.archived_at !== null }))
    .sort((a, b) => b.count - a.count);
}

const CHALLENGE_STATUS_LABEL: Record<string, string> = {
  proposed: "Propuesto",
  active: "En curso",
  declined: "Rechazado",
  cancelled: "Cancelado",
  finished: "Terminado",
};

export type ChallengeRow = {
  id: string;
  creator_id: string;
  rival_id: string;
  status: string;
  created_at: string;
  starts_on: string | null;
  weeks: number;
  fine_amount: number;
  stake_note: string | null;
  settled_at: string | null;
  cancelled_at: string | null;
  creator_habit_id: string;
  rival_habit_id: string | null;
  challenge_items: { creator_habit_id: string | null; rival_habit_id: string | null; status: string }[] | null;
};
export type DebtRow = { challenge_id: string; creditor_id: string; debtor_id: string; amount: number; paid_at: string | null };

export type AdminChallenge = {
  id: string;
  role: "creador" | "rival";
  rivalId: string;
  myHabits: string[];
  rivalHabits: string[];
  status: string;
  statusLabel: string;
  tone: Tone;
  startsOn: string | null;
  endsOn: string | null;
  createdAt: string;
  /** "Multa" for money or nothing, "Si no cumples" for a free-text stake (like the app's ChallengeCard). */
  stakeLabel: string;
  stake: string;
  /** Unpaid debts in this reto: what the user owes / is owed. */
  owes: number;
  owed: number;
};

/** All habit ids a list of retos touches (to resolve names in one read). */
export function challengeHabitIds(rows: readonly ChallengeRow[]): string[] {
  const ids = new Set<string>();
  for (const r of rows) {
    ids.add(r.creator_habit_id);
    if (r.rival_habit_id) ids.add(r.rival_habit_id);
    for (const i of r.challenge_items ?? []) {
      if (i.creator_habit_id) ids.add(i.creator_habit_id);
      if (i.rival_habit_id) ids.add(i.rival_habit_id);
    }
  }
  return [...ids];
}

/** Last day of a reto that runs `weeks` weeks from `startsOn` ("YYYY-MM-DD"), or null before it starts. */
function endsOn(startsOn: string | null, weeks: number): string | null {
  if (!startsOn || !/^\d{4}-\d{2}-\d{2}$/.test(startsOn)) return null;
  const d = new Date(`${startsOn}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + weeks * 7 - 1);
  return d.toISOString().slice(0, 10);
}

const LIVE_ITEM = new Set(["proposed", "active"]);

export function mapChallenges(
  rows: readonly ChallengeRow[],
  userId: string,
  habitNames: ReadonlyMap<string, string>,
  debts: readonly DebtRow[],
): AdminChallenge[] {
  const name = (id: string) => habitNames.get(id) ?? GONE_HABIT;
  return rows.map((r) => {
    const creator = r.creator_id === userId;
    const creatorIds = new Set<string>([r.creator_habit_id]);
    const rivalIds = new Set<string>(r.rival_habit_id ? [r.rival_habit_id] : []);
    for (const i of r.challenge_items ?? []) {
      if (!LIVE_ITEM.has(i.status)) continue;
      if (i.creator_habit_id) creatorIds.add(i.creator_habit_id);
      if (i.rival_habit_id) rivalIds.add(i.rival_habit_id);
    }
    const unpaid = debts.filter((d) => d.challenge_id === r.id && !d.paid_at);
    const sum = (pick: (d: DebtRow) => boolean) => unpaid.filter(pick).reduce((n, d) => n + d.amount, 0);
    const mine = [...(creator ? creatorIds : rivalIds)].map(name);
    const theirs = [...(creator ? rivalIds : creatorIds)].map(name);
    return {
      id: r.id,
      role: creator ? "creador" : "rival",
      rivalId: creator ? r.rival_id : r.creator_id,
      myHabits: mine,
      rivalHabits: theirs,
      status: r.status,
      statusLabel: CHALLENGE_STATUS_LABEL[r.status] ?? r.status,
      tone: r.status === "active" ? "accent" : r.status === "proposed" ? "outline" : "neutral",
      startsOn: r.starts_on,
      endsOn: endsOn(r.starts_on, r.weeks),
      createdAt: r.created_at,
      ...stakeOf(r.fine_amount, r.stake_note),
      owes: sum((d) => d.debtor_id === userId),
      owed: sum((d) => d.creditor_id === userId),
    };
  });
}

export type MembershipRow = {
  id: string;
  group_id: string;
  is_live: boolean;
  joined_at: string;
  left_at: string | null;
  left_reason: string | null;
  role: string;
  habit_id: string | null;
  groups: { name: string; archived_at: string | null } | null;
};

export type AdminMembership = {
  id: string;
  groupId: string;
  name: string;
  members: number;
  admin: boolean;
  live: boolean;
  stateLabel: string;
  tone: Tone;
  joinedAt: string;
  leftAt: string | null;
  habitName: string | null;
};

/** group id -> live member count, from rows of live memberships. */
export function memberCounts(rows: readonly { group_id: string }[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const r of rows) m.set(r.group_id, (m.get(r.group_id) ?? 0) + 1);
  return m;
}

const LEFT_LABEL: Record<string, string> = { left: "Salió", removed: "Expulsado", account_deleted: "Cuenta eliminada" };

export function mapMemberships(
  rows: readonly MembershipRow[],
  counts: ReadonlyMap<string, number>,
  habitNames: ReadonlyMap<string, string>,
): AdminMembership[] {
  return rows.map((r) => {
    // is_live is false both after leaving and while the group is archived (see 0023_groups.sql).
    const stateLabel = r.left_at ? (LEFT_LABEL[r.left_reason ?? ""] ?? "Salió") : r.is_live ? "Activo" : "Grupo archivado";
    return {
      id: r.id,
      groupId: r.group_id,
      name: r.groups?.name ?? "Grupo sin nombre",
      members: counts.get(r.group_id) ?? 0,
      admin: r.role === "admin",
      live: r.is_live,
      stateLabel,
      tone: r.is_live ? "accent" : "neutral",
      joinedAt: r.joined_at,
      leftAt: r.left_at,
      habitName: r.habit_id ? (habitNames.get(r.habit_id) ?? GONE_HABIT) : null,
    };
  });
}

function stakeOf(fine: number, note: string | null): { stakeLabel: string; stake: string } {
  if (fine > 0) return { stakeLabel: "Multa", stake: formatCLP(fine) };
  const text = note?.trim();
  return text ? { stakeLabel: "Si no cumples", stake: text } : { stakeLabel: "Multa", stake: "ninguna" };
}
