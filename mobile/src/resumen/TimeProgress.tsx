import { View } from "react-native";
import { monthTitle, shiftMonth, type MonthKey } from "@/domain/calendar";
import { formatDuration, monthlyTime, type TimeEntry } from "@/domain/time";
import type { LocalDate } from "@/domain/types";
import { logEntryHref } from "@/lib/log-text";
import { useOpen } from "../nav/open-path";
import { Button, ListCard } from "../ui";
import { NowBefore, ProgressLineRow, ProgressLink, ProgressStats, Stat, TodayEntryLink } from "./parts";

/**
 * Habit detail > PROGRESO for a time habit: hours of the month against the last, the average per day with time, pomodoros,
 * "Medir tiempo" and the links. `entries` may hold every time habit of the user: only this habit's are counted.
 */
export function TimeProgress({ habitId, month, today, entries, todayEntry }: {
  habitId: string;
  month: MonthKey;
  today: LocalDate;
  entries: TimeEntry[];
  /** Today's check-in and whether it already has time; null without a check-in today. */
  todayEntry: { logged: boolean } | null;
}) {
  const open = useOpen();
  const prevMonth = shiftMonth(month, -1);
  const prevName = monthTitle(prevMonth).name;
  const now = monthlyTime(entries, month, habitId);
  const prev = monthlyTime(entries, prevMonth, habitId);
  return (
    <ListCard>
      <ProgressStats>
        <Stat label="Tiempo este mes" value={formatDuration(now.minutes)} caption={`${prevName}: ${formatDuration(prev.minutes)}`} />
        <Stat
          label="Promedio por día"
          value={now.days === 0 ? "-" : formatDuration(now.averagePerDay)}
          caption={now.days === 0 ? "Sin días con tiempo" : `${now.days} ${now.days === 1 ? "día" : "días"} con tiempo`}
        />
      </ProgressStats>
      <ProgressLineRow icon="timer" trailing={<NowBefore now={now.pomodoros} before={`${prevName}: ${prev.pomodoros}`} />}>Pomodoros este mes</ProgressLineRow>
      <View style={{ padding: 16 }}>
        <Button label="Medir tiempo" icon="timer" onPress={() => open(`/habitos/${habitId}/pomodoro`)} />
      </View>
      {todayEntry ? <TodayEntryLink href={logEntryHref(habitId, "time", today)} logged={todayEntry.logged} /> : null}
      <ProgressLink href="/resumen/tiempo" label="Ver tiempo por mes" />
    </ListCard>
  );
}
