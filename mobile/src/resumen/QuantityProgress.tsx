import { dayLabel, monthTitle, shiftMonth, type MonthKey } from "@/domain/calendar";
import { formatAmount, monthlyQuantity, type QuantityConfig, type QuantityEntry } from "@/domain/quantity";
import type { LocalDate } from "@/domain/types";
import { ListCard, Txt } from "../ui";
import { ProgressLineRow, ProgressLink, ProgressStats, Stat } from "./parts";

/**
 * Habit detail > PROGRESO for a quantity habit: the average per day and the days the goal was met against the last month,
 * and the best day. Sums are added from Hoy, so no entry link.
 */
export function QuantityProgress({ habitId, month, config, entries, doneDates }: { habitId: string; month: MonthKey; config: QuantityConfig; entries: QuantityEntry[]; doneDates: LocalDate[] }) {
  const prevMonth = shiftMonth(month, -1);
  const prevName = monthTitle(prevMonth).name;
  const now = monthlyQuantity(entries, doneDates, month, config);
  const prev = monthlyQuantity(entries, doneDates, prevMonth, config);
  const perDay = (m: { days: number; average: number }) => (m.days === 0 ? "-" : formatAmount(m.average, config));
  return (
    <ListCard>
      <ProgressStats>
        <Stat label="Promedio por día" value={perDay(now)} caption={`${prevName}: ${perDay(prev)}`} />
        <Stat label="Días cumplidos" value={now.reached} caption={`${prevName}: ${prev.reached}`} />
      </ProgressStats>
      {now.bestDay ? (
        <ProgressLineRow icon="drop" muted={`Mejor día · ${dayLabel(now.bestDay.date)}`}>
          <Txt v="mono" style={{ fontSize: 15 }}>{formatAmount(now.bestDay.total, config)}</Txt>
        </ProgressLineRow>
      ) : null}
      <ProgressLink href={`/resumen/cantidad/${habitId}`} label="Ver por mes" />
    </ListCard>
  );
}
