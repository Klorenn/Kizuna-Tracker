import { Barbell, CaretRight } from "@phosphor-icons/react/dist/ssr";
import { OfflineLink } from "@/components/OfflineLink";
import { logEntryHref } from "@/components/logs/DayLogDetail";
import { topExercises } from "@/components/logs/progress-view";
import { ProgressStat, TodayEntryLink, progressLink } from "@/components/logs/ReadingProgress";
import { Card } from "@/components/ui/Card";
import { dayLabel, monthTitle, shiftMonth, type MonthKey } from "@/domain/calendar";
import {
  formatKg,
  gymVisits,
  logSubtitle,
  type ExerciseRef,
  type WorkoutDraft,
  type WorkoutSet,
} from "@/domain/logs";
import type { LocalDate } from "@/domain/types";

/** Habit detail > PROGRESO for a workout habit: visits, last workout, top exercises, links. */
export function WorkoutProgress({
  habitId,
  month,
  today,
  exercises,
  sets,
  sessions,
  visits,
  todayEntry,
  pendingDate = null,
}: {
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
  const prevMonth = shiftMonth(month, -1);
  const prevName = monthTitle(prevMonth).name;
  const last = [...sessions].sort((a, b) => b.date.localeCompare(a.date))[0] ?? null;
  const top = topExercises(sets, exercises, 3);

  return (
    <Card>
      <div className="flex gap-3 p-4">
        <ProgressStat label="Visitas este mes" value={gymVisits(visits, month)} caption={`${prevName}: ${gymVisits(visits, prevMonth)}`} />
      </div>
      {last ? (
        <OfflineLink
          href={logEntryHref(habitId, "workout", last.date)}
          aria-label={`Editar el entrenamiento del ${dayLabel(last.date)}`}
          className="flex items-center gap-3 border-t border-line px-4 py-3 transition-colors duration-[120ms] hover:bg-field"
        >
          <Barbell size={20} weight="light" aria-hidden className="shrink-0 text-ink" />
          <div className="min-w-0 flex-1">
            <p className="text-small text-muted">Último entrenamiento · {dayLabel(last.date)}</p>
            <p className="truncate text-body text-ink">
              {logSubtitle({ kind: "workout", dayTypes: last.dayTypes, exerciseCount: last.exercises.length })}
            </p>
          </div>
          <CaretRight size={18} weight="light" aria-hidden className="shrink-0 text-muted" />
        </OfflineLink>
      ) : null}
      {top.length > 0 ? (
        <ul aria-label="Ejercicios más usados">
          {top.map((e) => (
            <li key={e.id}>
              <OfflineLink href={`/resumen/ejercicio/${e.id}`} className={progressLink}>
                <span className="min-w-0 flex-1 truncate">{e.name}</span>
                <span className="shrink-0 font-mono text-small text-muted">Mejor {formatKg(e.bestKg)}</span>
                <CaretRight size={18} weight="light" aria-hidden className="shrink-0 text-muted" />
              </OfflineLink>
            </li>
          ))}
        </ul>
      ) : null}
      {todayEntry ? (
        <TodayEntryLink
          href={logEntryHref(habitId, "workout", today)}
          logged={todayEntry.logged}
          addLabel="Registrar entrenamiento"
          editLabel="Editar entrenamiento de hoy"
        />
      ) : null}
      {pendingDate && pendingDate !== today ? (
        <TodayEntryLink
          href={logEntryHref(habitId, "workout", pendingDate)}
          logged={false}
          addLabel={`Registrar entrenamiento · ${dayLabel(pendingDate)}`}
        />
      ) : null}
      <OfflineLink href="/resumen/gimnasio" className={progressLink}>
        <span className="flex-1">Ver gimnasio por mes</span>
        <CaretRight size={18} weight="light" aria-hidden className="text-muted" />
      </OfflineLink>
    </Card>
  );
}
