import { localDate } from "@/domain/dates";
import { HABIT_ICONS, type IconKey } from "@/domain/presets";
import type { ChallengeCardData } from "@/components/challenge-card-data";
import { avatarUrl } from "@/lib/avatar";
import {
  createSubline,
  habitDraftFromChallenge,
  habitKindLabel,
  sourceFromRow,
  type SourceHabitRow,
} from "@/lib/challenge-accept";
import {
  challengeFrequency,
  cancelledLabel,
  countDone,
  dayMonthLabel,
  endsOn,
  failedPeriodCount,
  finishedScore,
  firstName,
  frequencyLabel,
  itemViews,
  periodStatus,
  subRetosLabel,
  weekdayLabel,
  type ItemRow,
} from "@/lib/challenge-view";
import { fetchAll } from "@/lib/paginate";
import { buildCardItems, itemHabitIds, type HabitRow } from "@/lib/retos-cards";
import { loadOpenPractice } from "./practica/practica-data";
import { reader, type Db } from "./strict-data";

/** A challenge with its sub-retos embedded (one read; challenge_items is not in the generated types yet). */
type ChallengeListRow = {
  id: string;
  creator_id: string;
  rival_id: string;
  creator_habit_id: string;
  rival_habit_id: string | null;
  cancel_requested_by: string | null;
  frequency_type: string;
  target_per_week: number | null;
  requires_photo: boolean;
  weeks: number;
  fine_amount: number;
  stake_note: string | null;
  timezone: string;
  status: string;
  starts_on: string | null;
  created_at: string;
  challenge_items: ItemRow[] | null;
};

const ITEM_COLUMNS = "id,position,status,creator_habit_id,rival_habit_id,target_per_week,requires_photo,proposed_by,starts_on";

/** Retos: the cards of each section (terminados: the last ten) and the open practice. */
export async function loadRetos(supabase: Db, userId: string, strict = false) {
  const { ok } = reader(strict);
  // every list here grows with time: read past the 1000-row cap instead of truncating
  const challenges = (await fetchAll<unknown>((from, to) =>
    supabase
      .from("challenges")
      .select(
        `id,creator_id,rival_id,creator_habit_id,rival_habit_id,cancel_requested_by,frequency_type,target_per_week,requires_photo,weeks,fine_amount,stake_note,timezone,status,starts_on,created_at,challenge_items(${ITEM_COLUMNS})`,
      )
      .in("status", ["proposed", "active", "finished", "cancelled", "declined"])
      .order("created_at", { ascending: false })
      .order("id")
      .range(from, to),
  )) as ChallengeListRow[];
  // live sub-retos per challenge, oriented to the viewer
  const itemsOf = (c: ChallengeListRow) => itemViews(c.challenge_items ?? [], c, userId);
  const now = new Date();

  const otherOf = (c: { creator_id: string; rival_id: string }) =>
    c.creator_id === userId ? c.rival_id : c.creator_id;
  const people = [...new Set(challenges.map(otherOf))];
  const habitIds = [
    ...new Set([
      ...challenges.flatMap((c) => [c.creator_habit_id, c.rival_habit_id].filter((x): x is string => !!x)),
      ...itemHabitIds(challenges.flatMap((c) => c.challenge_items ?? [])),
    ]),
  ];
  // progress is only shown for the period running now: read just those days, not every check-in
  const running = challenges.flatMap((c) => {
    if (c.status !== "active") return [];
    const st = periodStatus(c, localDate(now, c.timezone));
    return st.state === "running" ? [{ c, start: st.period.start }] : [];
  });
  const runningHabitIds = [
    ...new Set(
      running.flatMap(({ c }) => [
        ...[c.creator_habit_id, c.rival_habit_id].filter((x): x is string => !!x),
        ...itemHabitIds((c.challenge_items ?? []).filter((i) => i.status === "active")),
      ]),
    ),
  ];
  const since = running.reduce<string | null>((min, r) => (min === null || r.start < min ? r.start : min), null);

  const stakeFreeIds = challenges.filter((c) => c.status === "finished" && c.fine_amount === 0).map((c) => c.id);
  const [{ data: profiles }, { data: habits }, { data: myHabits }, debts, checkins, stakeResults] =
    await Promise.all([
      people.length
        ? supabase.from("public_profiles").select("id,display_name,avatar_path,avatar_preset").in("id", people).then(ok)
        : Promise.resolve({ data: [] }),
      habitIds.length
        ? supabase
            .from("habits")
            .select(
              "id,name,icon,color,log_type,quantity_unit,quantity_label,quantity_target,quantity_step,quantity_display,glass_ml",
            )
            .in("id", habitIds)
            .then(ok)
        : Promise.resolve({ data: [] }),
      supabase
        .from("habits")
        .select("id,name,requires_photo")
        .eq("user_id", userId)
        .is("archived_at", null)
        .neq("visibility", "private")
        .then(ok),
      fetchAll((from, to) =>
        supabase
          .from("debts")
          .select("id,challenge_id,debtor_id,creditor_id,amount,paid_at")
          .order("id")
          .range(from, to),
      ),
      runningHabitIds.length && since
        ? fetchAll((from, to) =>
            supabase
              .from("checkins")
              .select("habit_id,local_date")
              .in("habit_id", runningHabitIds)
              .is("rejected_at", null)
              .gte("local_date", since)
              .order("local_date")
              .order("habit_id")
              .range(from, to),
          )
        : Promise.resolve([]),
      stakeFreeIds.length
        ? fetchAll<{ challenge_id: string; period_start: string; player_id: string; met: boolean }>((from, to) =>
            supabase
              .from("challenge_item_results")
              .select("challenge_id,period_start,player_id,met")
              .in("challenge_id", stakeFreeIds)
              .eq("met", false)
              .order("challenge_id")
              .order("period_start")
              .range(from, to),
          )
        : Promise.resolve([]),
    ]);
  const nameOf = new Map((profiles ?? []).map((p) => [p.id, firstName(p.display_name)]));
  const avatarOf = new Map((profiles ?? []).map((p) => [p.id, p]));
  const habitName = new Map((habits ?? []).map((h) => [h.id, h.name]));
  const habitById = new Map((habits ?? []).map((h) => [h.id, h]));
  const eligible = (myHabits ?? []).map((h) => ({ id: h.id, name: h.name, requiresPhoto: h.requires_photo }));
  const habitRows = new Map((habits ?? []).map((h) => [h.id, h as unknown as HabitRow]));
  const datesByHabit = new Map<string, string[]>();
  for (const k of checkins) datesByHabit.set(k.habit_id, [...(datesByHabit.get(k.habit_id) ?? []), k.local_date]);

  const cards = challenges.map((c): { status: string; data: ChallengeCardData } => {
    const mine = c.creator_id === userId;
    const other = nameOf.get(otherOf(c)) ?? "Tu amigo";
    const creatorHabit = habitName.get(c.creator_habit_id) ?? "Hábito";
    const rivalHabit = c.rival_habit_id ? habitName.get(c.rival_habit_id) : undefined;
    const myHabit = mine ? creatorHabit : (rivalHabit ?? creatorHabit);
    const theirHabitId = mine ? c.rival_habit_id : c.creator_habit_id;
    const myHabitId = mine ? c.creator_habit_id : c.rival_habit_id;
    const f = challengeFrequency(c);
    const views = itemsOf(c);
    const runningNow = c.status === "active" ? periodStatus(c, localDate(now, c.timezone)) : null;
    const base = {
      id: c.id,
      // sub-retos: the first one names the card, the rest show as "+N sub-retos"
      items: buildCardItems({
        items: views,
        frequencyType: c.frequency_type === "weekly" ? "weekly" : "daily",
        habitById: habitRows,
        period: runningNow?.state === "running" ? runningNow.period : null,
        datesOf: (habitId) => datesByHabit.get(habitId) ?? [],
      }),
      moreLabel: subRetosLabel(views.length),
      weeksLabel: `${c.weeks} ${c.weeks === 1 ? "semana" : "semanas"}`,
      otherName: other,
      otherAvatar: avatarUrl(avatarOf.get(otherOf(c))?.avatar_path ?? null),
      otherPreset: avatarOf.get(otherOf(c))?.avatar_preset ?? null,
      habitName: myHabit,
      fine: c.fine_amount,
      stakeNote: c.stake_note,
      requiresPhoto: c.requires_photo,
    };
    const proposalSummary = [frequencyLabel(f), `${c.weeks} ${c.weeks === 1 ? "semana" : "semanas"}`].join(" · ");

    if (c.status === "proposed") {
      const src = habitById.get(c.creator_habit_id);
      const source = src ? sourceFromRow(src as SourceHabitRow) : null;
      const { simpleFallback } = source
        ? habitDraftFromChallenge(source, { frequency: f, requiresPhoto: c.requires_photo })
        : { simpleFallback: false };
      return {
        status: c.status,
        data: {
          ...base,
          kind: mine ? "outgoing" : "incoming",
          habitName: creatorHabit,
          summary: proposalSummary,
          habits: eligible,
          habitIcon: src && (HABIT_ICONS as readonly string[]).includes(src.icon) ? (src.icon as IconKey) : "target",
          habitKind: habitKindLabel(src?.log_type ?? "none"),
          createSubline: createSubline(f, c.requires_photo),
          createSimple: simpleFallback,
          sourceReadable: !!src,
        },
      };
    }

    const closing = endsOn(c);
    if (c.status === "active") {
      const today = localDate(now, c.timezone);
      const st = periodStatus(c, today);
      const myDates = myHabitId ? (datesByHabit.get(myHabitId) ?? []) : [];
      const theirDates = theirHabitId ? (datesByHabit.get(theirHabitId) ?? []) : [];
      let summary = "";
      let progress: ChallengeCardData["progress"];
      if (st.state === "pending") {
        summary = `Empieza el ${c.starts_on ? weekdayLabel(c.starts_on) : ""} · ${frequencyLabel(f).toLowerCase()}`;
      } else if (st.state === "over") {
        summary = "Cerrando el último período";
      } else if (f.type === "weekly") {
        summary = `Semana ${st.index} de ${st.total} · cierra el ${weekdayLabel(st.period.end)}`;
        progress = {
          type: "weekly",
          target: f.target,
          you: countDone(st.period, myDates),
          them: countDone(st.period, theirDates),
        };
      } else {
        summary = `Diario · día ${st.index} de ${st.total}`;
        progress = {
          type: "daily",
          youDone: countDone(st.period, myDates) > 0,
          themDone: countDone(st.period, theirDates) > 0,
        };
      }
      return { status: c.status, data: { ...base, kind: "active", summary, progress } };
    }

    if (c.status === "declined") {
      return {
        status: c.status,
        data: {
          ...base,
          kind: "finished",
          summary: mine ? `${other} rechazó el reto` : "Rechazaste el reto",
          outcome: "Rechazado",
          link: false,
        },
      };
    }

    // finished / cancelled
    const mineDebts = debts.filter((d) => d.challenge_id === c.id);
    const iOwe = mineDebts.filter((d) => d.debtor_id === userId).reduce((s, d) => s + d.amount, 0);
    const theyOwe = mineDebts.filter((d) => d.creditor_id === userId).reduce((s, d) => s + d.amount, 0);
    const misses = stakeResults.filter((r) => r.challenge_id === c.id);
    const score = finishedScore({
      fineAmount: c.fine_amount,
      myDebt: iOwe,
      theirDebt: theyOwe,
      myFailedPeriods: failedPeriodCount(misses, userId),
      theirFailedPeriods: failedPeriodCount(misses, otherOf(c)),
    });
    const theyFailed = c.fine_amount > 0 ? mineDebts.filter((d) => d.debtor_id !== userId).length : failedPeriodCount(misses, otherOf(c));
    const outcome = c.status === "cancelled" ? cancelledLabel(c) : score === "won" ? "Ganaste" : score === "lost" ? "Perdiste" : "Empate";
    const unit = f.type === "daily" ? "días" : "semanas";
    const summary =
      c.status === "cancelled"
        ? cancelledLabel(c)
        : `Terminó el ${closing ? dayMonthLabel(closing) : ""}${theyFailed > 0 ? ` · ${other} falló ${theyFailed} ${unit}` : ""}`;
    return { status: c.status, data: { ...base, kind: "finished", summary, outcome } };
  });

  const practice = await loadOpenPractice(supabase, userId, now, strict);
  const of = (...statuses: string[]) => cards.filter((c) => statuses.includes(c.status)).map((c) => c.data);
  return {
    active: of("active"),
    proposed: of("proposed"),
    done: of("finished", "cancelled", "declined").slice(0, 10),
    practice,
  };
}
