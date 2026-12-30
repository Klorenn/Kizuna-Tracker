import { dayLabel, monthTitle, shiftMonth, type MonthKey } from "@/domain/calendar";
import { CARDIO_KIND_LABEL, cardioSummary, formatDistance, formatPace, monthlyCardio, type CardioEntry } from "@/domain/cardio";
import type { LocalDate } from "@/domain/types";
import { cardioKind } from "@/lib/log-cards";
import { logEntryHref } from "@/lib/log-text";
import { ListCard } from "../ui";
import { NowBefore, ProgressLineRow, ProgressLink, ProgressStats, Stat, TodayEntryLink } from "./parts";

/** Habit detail > PROGRESO for a distance habit: km of the month against the last, outings, best pace (runs only) and the latest outing. */
export function CardioProgress({ habitId, month, today, entries, todayEntry }: {
  habitId: string;
  month: MonthKey;
  today: LocalDate;
  entries: CardioEntry[];
  /** Today's check-in and whether it already has an outing; null without a check-in today. */
  todayEntry: { logged: boolean } | null;
}) {
  const prevMonth = shiftMonth(month, -1);
  const prevName = monthTitle(prevMonth).name;
  const now = monthlyCardio(entries, month);
  const prev = monthlyCardio(entries, prevMonth);
  const { kind } = cardioKind(entries);
  const last = [...entries].sort((a, b) => b.date.localeCompare(a.date))[0] ?? null;
  return (
    <ListCard>
      <ProgressStats>
        <Stat label="Distancia este mes" value={formatDistance(now.distanceM, kind)} caption={`${prevName}: ${formatDistance(prev.distanceM, kind)}`} />
        <Stat label="Salidas" value={now.outings} caption={`${prevName}: ${prev.outings}`} />
      </ProgressStats>
      <ProgressLineRow trailing={<NowBefore now={formatPace(now.bestPace)} before={`${prevName}: ${formatPace(prev.bestPace)}`} />}>Mejor ritmo</ProgressLineRow>
      {last ? <ProgressLineRow icon="person-simple-run" muted={`Última salida · ${dayLabel(last.date)}`}>{`${CARDIO_KIND_LABEL[last.kind]} · ${cardioSummary([last])}`}</ProgressLineRow> : null}
      {todayEntry ? <TodayEntryLink href={logEntryHref(habitId, "cardio", today)} logged={todayEntry.logged} /> : null}
      <ProgressLink href="/resumen/distancia" label="Ver distancia por mes" />
    </ListCard>
  );
}
