import { topExercises } from "@/components/logs/progress-view";
import { dayLabel, monthTitle, shiftMonth, type MonthKey } from "@/domain/calendar";
import { formatKg, gymVisits, logSubtitle, type ExerciseRef, type WorkoutDraft, type WorkoutSet } from "@/domain/logs";
import type { LocalDate } from "@/domain/types";
import { logEntryHref } from "@/lib/log-text";
import { useOpen } from "../nav/open-path";
import { ListCard, ListRow, Txt } from "../ui";
import { ProgressLink, ProgressStats, Stat, TodayEntryLink } from "./parts";

export { topExercises };

/** Habit detail > PROGRESO for a workout habit: visits, last workout, top exercises, links. */
export function WorkoutProgress({ habitId, month, today, exercises, sets, sessions, visits, todayEntry, pendingDate = null }: {
  habitId: string;
  month: MonthKey;
  today: LocalDate;
  exercises: ExerciseRef[];
  sets: WorkoutSet[];
  sessions: ({ date: LocalDate } & WorkoutDraft)[];
  visits: LocalDate[];
  todayEntry: { logged: boolean } | null;
  /** Latest check-in of this habit that still has no workout. Null when every visit is logged. */
  pendingDate?: LocalDate | null;
}) {
  const open = useOpen();
  const prevMonth = shiftMonth(month, -1);
  const last = [...sessions].sort((a, b) => b.date.localeCompare(a.date))[0] ?? null;
  return (
    <ListCard>
      <ProgressStats>
        <Stat label="Visitas este mes" value={gymVisits(visits, month)} caption={`${monthTitle(prevMonth).name}: ${gymVisits(visits, prevMonth)}`} />
      </ProgressStats>
      {last ? (
        <ListRow
          icon="barbell"
          accessibilityLabel={`Editar el entrenamiento del ${dayLabel(last.date)}`}
          onPress={() => open(logEntryHref(habitId, "workout", last.date))}
          label={<Txt v="small" color="muted">{`Último entrenamiento · ${dayLabel(last.date)}`}</Txt>}
          hint={<Txt numberOfLines={1}>{logSubtitle({ kind: "workout", dayTypes: last.dayTypes, exerciseCount: last.exercises.length })}</Txt>}
          chevron
        />
      ) : null}
      {topExercises(sets, exercises, 3).map((e) => <ProgressLink key={e.id} href={`/resumen/ejercicio/${e.id}`} label={e.name} value={`Mejor ${formatKg(e.bestKg)}`} />)}
      {todayEntry ? <TodayEntryLink href={logEntryHref(habitId, "workout", today)} logged={todayEntry.logged} addLabel="Registrar entrenamiento" editLabel="Editar entrenamiento de hoy" /> : null}
      {pendingDate && pendingDate !== today ? <TodayEntryLink href={logEntryHref(habitId, "workout", pendingDate)} logged={false} addLabel={`Registrar entrenamiento · ${dayLabel(pendingDate)}`} /> : null}
      <ProgressLink href="/resumen/gimnasio" label="Ver gimnasio por mes" />
    </ListCard>
  );
}
