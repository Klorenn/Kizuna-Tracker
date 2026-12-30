import { canReject, periodsFor, REJECT_WINDOW_MS } from "@/domain/challenges";
import { localDate } from "@/domain/dates";
import { toHabitColor } from "@/domain/habit-colors";
import { netBalances } from "@/domain/ledger";
import { avatarUrl } from "@/lib/avatar";
import { readChallengeCheckins } from "@/lib/challenge-checkins";
import { canDeleteChallenge, canEditChallenge, REJECT_LABEL, stakePhrase, type RejectReason } from "@/lib/challenge-form";
import { challengeActivity, type ChallengeHabitSide } from "@/lib/challenge-stats";
import {
  challengeFrequency,
  countingDates,
  cancelledLabel,
  dayMonthLabel,
  endsOn,
  failedPeriodCount,
  failureHistory,
  finishedScore,
  firstName,
  frequencyLabel,
  itemNamesOf,
  itemProgress,
  itemViews,
  periodStatus,
  subRetosLabel,
  weekdayLabel,
  type ItemResultRow,
  type ItemRow,
} from "@/lib/challenge-view";
import { loadCheckinDates } from "@/lib/checkin-dates";
import { pairRecord } from "@/lib/friend-view";
import type { ItemRowData } from "@/lib/item-accept";
import { fetchAll } from "@/lib/paginate";
import { itemHabitIds } from "@/lib/retos-cards";
import { streakWindow } from "@/lib/stats";
import type { Database } from "@/lib/supabase/database.types";
import { reader, type Db } from "../strict-data";

type ChallengeRow = Database["public"]["Tables"]["challenges"]["Row"] & { challenge_items: ItemRow[] | null };
const ITEM_COLUMNS = "id,position,status,creator_habit_id,rival_habit_id,target_per_week,requires_photo,proposed_by,starts_on";

/** Whether a proof photo can still be rejected, and what its card says about it. */
export function photoWindow(createdAt: string, now: Date): { rejectable: boolean; note: string | null } {
  const rejectable = canReject(new Date(createdAt), now);
  const left = Math.ceil((new Date(createdAt).getTime() + REJECT_WINDOW_MS - now.getTime()) / 3_600_000);
  return { rejectable, note: rejectable ? `Puedes rechazarla durante ${left} h más` : null };
}

/**
 * Everything the detail of a challenge shows, as plain JSON. Null: it does not exist (or is not yours). `state: "list"`:
 * proposed or declined, it lives on Retos. Photos come as paths of the `proofs` bucket: the caller signs them.
 */
export async function loadChallengeDetail(supabase: Db, userId: string, id: string, strict = false) {
  const { ok, or } = reader(strict);
  // the sub-retos come embedded: one read, no extra round trip before the parallel batch
  const { data: row } = ok(
    await supabase
      .from("challenges")
      .select(`*,challenge_items(${ITEM_COLUMNS})`)
      .eq("id", id)
      .maybeSingle(),
  );
  const c = row as ChallengeRow | null;
  if (!c) return null;
  // no screen of its own: the card on Retos is where it is answered
  if (c.status === "proposed" || c.status === "declined") return { state: "list" as const };

  const mine = c.creator_id === userId;
  const otherId = mine ? c.rival_id : c.creator_id;
  const allItems = c.challenge_items ?? [];
  // live sub-retos (proposed or active), position order, habits oriented to the viewer
  const views = itemViews(allItems, c, userId);
  const active = views.filter((v) => v.status === "active");
  const pending = views.filter((v) => v.status === "proposed");
  // the first one mirrors the legacy columns: it names the challenge and feeds the legacy history text
  const first = views[0];
  const myHabitId = first ? first.myHabitId : mine ? c.creator_habit_id : c.rival_habit_id;
  const theirHabitId = first ? first.theirHabitId : mine ? c.rival_habit_id : c.creator_habit_id;
  const habitIds = [
    ...new Set([
      ...[c.creator_habit_id, c.rival_habit_id].filter((x): x is string => !!x),
      ...itemHabitIds(allItems),
    ]),
  ];

  // my habits that can answer a sub-reto proposed to me (only read when there is one to answer)
  const answering = c.status === "active" && pending.some((v) => v.pendingFor === "me");
  const now = new Date();
  const today = localDate(now, c.timezone);
  const historyFrom = streakWindow(today).from;
  const pairOr = `and(creator_id.eq.${userId},rival_id.eq.${otherId}),and(creator_id.eq.${otherId},rival_id.eq.${userId})`;
  const debtOr = `and(debtor_id.eq.${userId},creditor_id.eq.${otherId}),and(debtor_id.eq.${otherId},creditor_id.eq.${userId})`;
  const [{ data: profile }, { data: habits }, { data: checkins }, { data: debts }, { data: closed }, { data: friends }, { data: me }, itemResults, { data: myHabits }, wideDates, pairChallenges, pairDebts] =
    await Promise.all([
      supabase.from("public_profiles").select("display_name,avatar_path,avatar_preset").eq("id", otherId).maybeSingle().then(ok),
      supabase.from("habits").select("id,name,color,frequency_type,target_per_week").in("id", habitIds).then(ok),
      c.starts_on
        ? readChallengeCheckins(supabase, habitIds, c.starts_on, endsOn(c) ?? c.starts_on).then((rows) => ({ data: rows }))
        : Promise.resolve({ data: [] }),
      supabase.from("debts").select("id,debtor_id,creditor_id,amount,paid_at,period_start").eq("challenge_id", c.id).then(ok),
      supabase.from("challenge_periods").select("period_start").eq("challenge_id", c.id).not("closed_at", "is", null).then(ok),
      // the rival's check-ins are only readable while we are friends
      supabase.rpc("is_friend", { a: userId, b: otherId }).then(ok),
      supabase.from("profiles").select("avatar_path,avatar_updated_at,avatar_preset").eq("id", userId).maybeSingle().then(ok),
      // per sub-reto outcomes of closed periods (none for periods closed before sub-retos: legacy text)
      fetchAll<unknown>((from, to) =>
        supabase
          .from("challenge_item_results")
          .select("period_start,item_id,player_id,met")
          .eq("challenge_id", id)
          .order("period_start")
          .order("item_id")
          .order("player_id")
          .range(from, to),
      ).then((rows) => rows as ItemResultRow[], or<ItemResultRow[]>([])),
      answering
        ? supabase
            .from("habits")
            .select("id,name,requires_photo")
            .eq("user_id", userId)
            .is("archived_at", null)
            .neq("visibility", "private")
            .order("position").order("created_at")
            .then(ok)
        : Promise.resolve({ data: [] as { id: string; name: string; requires_photo: boolean }[] }),
      habitIds.length
        ? loadCheckinDates(supabase, habitIds, historyFrom)
        : Promise.resolve({ ok: true as const, byHabit: new Map<string, string[]>() }),
      fetchAll<{ id: string; creator_id: string; rival_id: string; status: string }>((from, to) =>
        supabase
          .from("challenges")
          .select("id,creator_id,rival_id,status")
          .eq("status", "finished")
          .or(pairOr)
          .order("id")
          .range(from, to),
      ).then(
        (rows) => rows,
        or(null),
      ),
      fetchAll<{ challenge_id: string; debtor_id: string; creditor_id: string; amount: number; paid_at: string | null }>(
        (from, to) =>
          supabase
            .from("debts")
            .select("challenge_id,debtor_id,creditor_id,amount,paid_at")
            .or(debtOr)
            .order("id")
            .range(from, to),
      ).then(
        (rows) => rows,
        or(null),
      ),
    ]);
  if (!wideDates.ok) or(null)(new Error("read failed: checkin_dates"));

  const other = firstName(profile?.display_name);
  const habitRow = (habitId: string | null) => (habits ?? []).find((h) => h.id === habitId);
  const myHabitName = habitRow(myHabitId)?.name ?? "Hábito";
  const theirHabitName = habitRow(theirHabitId)?.name ?? myHabitName;
  const f = challengeFrequency(c);
  const st = periodStatus(c, today);
  const rows = checkins ?? [];
  // same rule as the close-periods cron, per sub-reto: from its start, and a photo sub-reto only counts photos
  const datesFor = (habitId: string | null, v: { requiresPhoto: boolean; startsOn: string | null }) =>
    habitId ? countingDates(rows, habitId, v.requiresPhoto, v.startsOn) : [];
  const itemFreq = c.frequency_type === "weekly" ? "weekly" : "daily";
  const bars = active.map((v) => {
    const mineDates = datesFor(v.myHabitId, v);
    const theirDates = datesFor(v.theirHabitId, v);
    return {
      v,
      myName: habitRow(v.myHabitId)?.name ?? "Hábito",
      theirName: habitRow(v.theirHabitId)?.name ?? "Hábito",
      myColor: toHabitColor(habitRow(v.myHabitId)?.color),
      theirColor: toHabitColor(habitRow(v.theirHabitId)?.color),
      mineDates,
      theirDates,
      progress:
        st.state === "running"
          ? itemProgress(v, itemFreq, st.period, (h) => (h === v.myHabitId ? mineDates : theirDates))
          : null,
    };
  });
  // legacy history text (periods without item results) speaks of the first sub-reto
  const firstBars = bars.find((b) => b.v.id === first?.id);
  const myDates = firstBars?.mineDates ?? [];
  const theirDates = firstBars?.theirDates ?? [];
  const moreLabel = subRetosLabel(views.length);

  const subtitle = [
    st.state === "running"
      ? f.type === "weekly"
        ? `Semana ${st.index} de ${st.total}`
        : `Día ${st.index} de ${st.total}`
      : st.state === "pending"
        ? `Empieza el ${c.starts_on ? weekdayLabel(c.starts_on) : ""}`
        : "Período final",
    frequencyLabel(f).toLowerCase(),
    stakePhrase(c.fine_amount, c.stake_note),
  ].join(" · ");

  // photos
  const photoBars = bars.filter((b) => b.v.requiresPhoto);
  const hasPhotos = photoBars.length > 0;
  const myItemHabits = new Set(bars.flatMap((b) => (b.v.myHabitId ? [b.v.myHabitId] : [])));
  const rejectedMine = rows.filter((k) => myItemHabits.has(k.habit_id) && k.rejected_at);
  // per-challenge counters: photos each player rejected, inside the challenge dates
  const rejectedByMe = rows.filter((k) => k.rejected_at && k.rejected_by === userId).length;
  const rejectedByOther = rows.filter((k) => k.rejected_at && k.rejected_by === otherId).length;
  // their photos on any photo sub-reto (newest first, from the read), from the sub-reto start
  const theirPhotos = rows.filter(
    (k) =>
      !k.rejected_at &&
      k.photo_path &&
      photoBars.some((b) => b.v.theirHabitId === k.habit_id && k.local_date >= (b.v.startsOn ?? "")),
  );
  const inWindow = theirPhotos.filter((k) => canReject(new Date(k.created_at), now)).slice(0, 5);
  const shown = hasPhotos ? (inWindow.length > 0 ? inWindow : theirPhotos.slice(0, 1)) : [];
  const timeFmt = new Intl.DateTimeFormat("es-CL", {
    timeZone: c.timezone,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
  const when = (iso: string) => {
    const d = localDate(new Date(iso), c.timezone);
    const day = d === today ? "hoy" : dayMonthLabel(d);
    return `${day} ${timeFmt.format(new Date(iso))}`;
  };

  // money
  const ledger = (debts ?? []).map((d) => ({
    id: d.id,
    debtorId: d.debtor_id,
    creditorId: d.creditor_id,
    amount: d.amount,
    paidAt: d.paid_at,
  }));
  const balance = netBalances(ledger, userId).get(otherId) ?? 0;
  const balanceCaption = balance > 0 ? `${other} te debe` : balance < 0 ? `Le debes a ${other}` : "Sin deudas";

  // failure history: from the ledger, which both players can always read (check-ins cannot)
  const history = failureHistory({
    periods: c.starts_on ? periodsFor(c.starts_on, c.weeks, f) : [],
    closedStarts: (closed ?? []).map((p) => p.period_start),
    debts: debts ?? [],
    myId: userId,
    otherName: other,
    frequency: f,
    myDates,
    theirDates: friends === true ? theirDates : null,
    itemResults,
    itemNames: itemNamesOf(allItems, mine, (h) => habitRow(h)?.name),
  });
  const label = f.type === "weekly" ? "Semana" : "Día";
  // same outcome rule as the Retos list: the viewer won when the rival owes more than they do
  const iOwe = (debts ?? []).filter((d) => d.debtor_id === userId).reduce((n, d) => n + d.amount, 0);
  const theyOwe = (debts ?? []).filter((d) => d.creditor_id === userId).reduce((n, d) => n + d.amount, 0);
  const score = finishedScore({
    fineAmount: c.fine_amount,
    myDebt: iOwe,
    theirDebt: theyOwe,
    myFailedPeriods: failedPeriodCount(itemResults, userId),
    theirFailedPeriods: failedPeriodCount(itemResults, otherId),
  });
  const iWon = c.status === "finished" && score === "won";
  const sideOf = new Map<string, "mine" | "theirs">();
  for (const v of views) {
    if (v.myHabitId) sideOf.set(v.myHabitId, "mine");
    if (v.theirHabitId) sideOf.set(v.theirHabitId, "theirs");
  }
  if (sideOf.size === 0) {
    if (myHabitId) sideOf.set(myHabitId, "mine");
    if (theirHabitId) sideOf.set(theirHabitId, "theirs");
  }
  const withFriend = friends === true;
  const statHabits: ChallengeHabitSide[] = wideDates.ok
    ? [...sideOf].flatMap(([habitId, side]) => {
        const row = habitRow(habitId);
        if (!row) return [];
        return [
          {
            side,
            frequency_type: row.frequency_type,
            target_per_week: row.target_per_week,
            dates: wideDates.byHabit.get(habitId) ?? [],
          },
        ];
      })
    : [];
  const activity =
    statHabits.some((h) => h.side === "mine" || withFriend) ? challengeActivity(statHabits, today, withFriend) : null;
  const headToHead =
    pairChallenges && pairDebts ? pairRecord(userId, otherId, pairChallenges, pairDebts) : null;

  const closesLabel = st.state === "running" ? (f.type === "weekly" ? `Cierra ${weekdayLabel(st.period.end).split(" ")[0]} 23:59` : "Cierra hoy 23:59") : undefined;

  return {
    state: "open" as const,
    id: c.id,
    active: c.status === "active",
    statusLabel: c.status === "active" ? "Activo" : c.status === "finished" ? "Terminado" : cancelledLabel(c),
    title: `${myHabitName} con ${other}`,
    moreLabel,
    subtitle,
    iWon,
    other,
    today,
    weekly: f.type === "weekly",
    closesLabel: closesLabel ?? null,
    me: { src: avatarUrl(me?.avatar_path ?? null, me?.avatar_updated_at), preset: me?.avatar_preset ?? null },
    them: { src: avatarUrl(profile?.avatar_path ?? null), preset: profile?.avatar_preset ?? null },
    bars: bars.map(({ v, myName, theirName, myColor, theirColor, progress }) => ({
      id: v.id,
      name: myName === theirName ? myName : `${myName} · ${theirName}`,
      startsLabel: progress === null && v.startsOn && v.startsOn > today ? `Empieza el ${weekdayLabel(v.startsOn)}` : null,
      target: progress?.type === "weekly" ? progress.target : 1,
      mine: { done: progress?.type === "weekly" ? progress.you : progress?.youDone ? 1 : 0, color: myColor },
      theirs: { done: progress?.type === "weekly" ? progress.them : progress?.themDone ? 1 : 0, color: theirColor },
    })),
    pending: pending.map(
      (v): ItemRowData => ({
        id: v.id,
        status: "proposed",
        pendingFor: v.pendingFor,
        myName: v.myHabitId ? (habitRow(v.myHabitId)?.name ?? "Hábito") : "",
        theirName: v.theirHabitId ? (habitRow(v.theirHabitId)?.name ?? "Hábito") : "",
        target: v.target,
        requiresPhoto: v.requiresPhoto,
        startsOn: v.startsOn,
      }),
    ),
    myHabits: (myHabits ?? []).map((h) => ({ id: h.id, name: h.name, requiresPhoto: h.requires_photo })),
    canAddItem: c.status === "active" && !c.cancel_requested_by,
    hasPhotos,
    photosLabel: `${inWindow.length > 1 ? "Fotos" : "Última foto"} de ${other}`,
    photosPending: inWindow.length > 0,
    photos: shown.map((k) => ({
      id: k.id,
      path: k.photo_path,
      who: habitRow(k.habit_id)?.name ?? theirHabitName,
      when: when(k.created_at),
      createdAt: k.created_at,
      duplicate: k.is_duplicate,
    })),
    rejectedByMe,
    rejectedByOther,
    activity: activity && {
      mine: activity.mine,
      theirs: activity.theirs,
      mineGrid: activity.mineGrid,
      theirsGrid: activity.theirsGrid,
    },
    headToHead: headToHead && { won: headToHead.won, lost: headToHead.lost },
    fine: c.fine_amount,
    stakeNote: c.stake_note,
    balance: Math.abs(balance),
    balanceCaption,
    rejectedMine: rejectedMine.map((k) => ({
      id: k.id,
      reason: REJECT_LABEL[k.reject_reason as RejectReason] ?? "Otro",
      day: dayMonthLabel(k.local_date),
    })),
    history: history.map((h) => ({ ...h, label: `${label} ${h.n}` })),
    canEdit: canEditChallenge(c.status, mine),
    canDelete: canDeleteChallenge(c.status, mine),
    cancelRequestedByMe: c.cancel_requested_by === userId,
    cancelRequestedByOther: Boolean(c.cancel_requested_by) && c.cancel_requested_by !== userId,
  };
}
export type ChallengeDetail = Extract<NonNullable<Awaited<ReturnType<typeof loadChallengeDetail>>>, { state: "open" }>;
