"use client";

import { CheckCircle, CircleHalf, Clock, ImageBroken, MinusCircle, WarningCircle } from "@phosphor-icons/react";
import { OfflineLink } from "@/components/OfflineLink";
import { useRouter } from "next/navigation";
import { useState, useTransition, type RefObject } from "react";
import { checkInOn, undoCheckIn } from "@/app/(app)/habitos/actions";
import { Button } from "@/components/ui/Button";
import { ZoomablePhoto } from "@/components/ui/PhotoZoom";
import { DayLogDetail, WeightRow } from "@/components/logs/DayLogDetail";
import { Sheet } from "@/components/ui/Sheet";
import { HabitIcon } from "@/components/habit-icon";
import { dayHeading } from "@/domain/calendar";
import { addDays } from "@/domain/dates";
import type { HabitColor } from "@/domain/habit-colors";
import type { LogType } from "@/domain/logs";
import type { IconKey } from "@/domain/presets";
import type { LocalDate } from "@/domain/types";
import { hasRecords, type HabitDay } from "@/lib/calendar-days";
import { dayRegisterTarget } from "@/lib/day-register";
import { REJECT_LABEL } from "@/lib/challenge-form";
import { useSignedUrls } from "@/lib/use-signed-urls";

export type CalendarHabitView = {
  id: string;
  name: string;
  color: HabitColor;
  icon: string;
  /** Habits with a detailed log show it (or "Registrar entrenamiento") on days with a check-in. */
  logType?: LogType;
  /** A photo habit registers from the camera, not from a plain check-in. */
  requiresPhoto?: boolean;
};

function Status({ entry }: { entry: HabitDay }) {
  const row = "flex items-center gap-1.5 text-small";
  switch (entry.status) {
    case "done":
      return (
        <p className={`${row} text-ink`}>
          <CheckCircle size={16} weight="light" aria-hidden />
          Hecho
        </p>
      );
    case "partial":
      return (
        <p className={`${row} text-ink`}>
          <CircleHalf size={16} weight="light" aria-hidden />
          En progreso
        </p>
      );
    case "rejected":
      return (
        <p className="inline-flex items-center gap-1.5 self-start rounded-full bg-alert-soft py-0.5 pl-2 pr-2.5 text-small text-ink">
          <WarningCircle size={16} weight="light" className="text-alert" aria-hidden />
          Rechazada · {REJECT_LABEL[entry.rejectReason ?? "other"]}
        </p>
      );
    case "pending":
      return (
        <p className={`${row} text-muted`}>
          <Clock size={16} weight="light" aria-hidden />
          Pendiente
        </p>
      );
    case "frozen":
      return (
        <p className={`${row} text-ink`}>
          <span aria-hidden>❄️</span>
          Salvado por un protector
        </p>
      );
    case "rest":
      return (
        <p className={`${row} text-muted`}>
          <MinusCircle size={16} weight="light" aria-hidden />
          Descansa
        </p>
      );
    default:
      return (
        <p className={`${row} text-muted`}>
          <MinusCircle size={16} weight="light" aria-hidden />
          No registrado
        </p>
      );
  }
}

function Thumb({ url, alt, label }: { url: string | null | undefined; alt: string; label: string | null }) {
  return (
    <figure className="flex w-16 flex-col gap-1">
      <span className="relative flex size-16 items-center justify-center overflow-hidden rounded-md border border-line bg-field text-muted">
        {url ? (
          <ZoomablePhoto src={url} alt={alt} className="absolute inset-0" imgClassName="size-full object-cover" />
        ) : url === null ? (
          <>
            <ImageBroken size={20} weight="light" aria-hidden />
            <span className="sr-only">Foto no disponible</span>
          </>
        ) : (
          <span className="sr-only">Cargando foto</span>
        )}
      </span>
      {label ? <figcaption className="truncate text-label text-muted">{label}</figcaption> : null}
    </figure>
  );
}

/** Day detail: every habit of that day with its status, items, time and proof photos. */
export function DaySheet({
  date,
  today,
  entries,
  habits,
  single,
  onClose,
  returnFocusRef,
  weightKg,
  yesterdayOpen = false,
}: {
  date: LocalDate;
  today: LocalDate;
  entries: HabitDay[];
  habits: CalendarHabitView[];
  /** Habit detail page: one habit, no need to repeat its name as a list. */
  single: boolean;
  onClose: () => void;
  /** The tapped day cell: focus goes back there on close. */
  returnFocusRef?: RefObject<HTMLElement | null>;
  /** That day's weigh-in. Private: pass it only on the owner's own calendar. */
  weightKg?: number | null;
  /** Yesterday stays markable until local noon. The server is the authority if the page is stale. */
  yesterdayOpen?: boolean;
}) {
  const byId = new Map(habits.map((h) => [h.id, h]));
  const records = hasRecords(entries);
  const shown = records ? entries : [];
  const urls = useSignedUrls(shown.flatMap((e) => e.photos.map((p) => p.path)));
  const title = dayHeading(date, today);

  return (
    <Sheet open title={title} onClose={onClose} returnFocusRef={returnFocusRef}>
      <div className="-mx-5 max-h-[min(62dvh,560px)] overflow-y-auto px-5">
        {records ? (
          <ul className="flex flex-col divide-y divide-line">
            {shown.map((e) => {
              const habit = byId.get(e.habitId);
              if (!habit) return null;
              return (
                <li key={e.habitId} data-habit-color={habit.color} className="flex gap-3 py-3 first:pt-0">
                  <span
                    aria-hidden
                    className="flex size-10 shrink-0 items-center justify-center rounded-md bg-(--habit-soft) text-ink ring-[1.5px] ring-inset ring-(--habit)"
                  >
                    <HabitIcon name={habit.icon as IconKey} size={20} />
                  </span>
                  <div className="flex min-w-0 flex-1 flex-col gap-1">
                    <div className="flex items-baseline gap-2">
                      <p className="min-w-0 flex-1 truncate text-body font-medium text-ink">{habit.name}</p>
                      {e.time ? (
                        <p className="shrink-0 font-mono text-small text-muted">
                          <span className="sr-only">a las </span>
                          {e.time}
                        </p>
                      ) : null}
                    </div>
                    <Status entry={e} />
                    {e.items ? (
                      <p className="text-small text-muted">
                        <span className="text-ink">
                          <span className="font-mono">{e.items.done}</span> de{" "}
                          <span className="font-mono">{e.items.total}</span>
                        </span>
                        : {e.items.labels.join(", ")}
                      </p>
                    ) : null}
                    {habit.logType &&
                    habit.logType !== "none" &&
                    (e.status === "done" ||
                      e.status === "rejected" ||
                      // sums under the goal: no check-in yet, but the day has its list of sums
                      (habit.logType === "quantity" && e.log?.kind === "quantity")) ? (
                      <DayLogDetail
                        log={e.log}
                        habitId={habit.id}
                        logType={habit.logType}
                        date={date}
                        isToday={date === today}
                        hasCheckin={e.status === "done" || e.status === "rejected"}
                      />
                    ) : null}
                    {e.photos.length > 0 ? (
                      <div className="flex flex-wrap gap-2 pt-1">
                        {e.photos.map((p) => (
                          <Thumb
                            key={p.path}
                            url={urls[p.path]}
                            alt={`Foto de ${habit.name}${p.label ? `, ${p.label}` : ""}`}
                            label={p.label}
                          />
                        ))}
                      </div>
                    ) : null}
                  </div>
                </li>
              );
            })}
            {weightKg != null ? (
              <li>
                <WeightRow kg={weightKg} />
              </li>
            ) : null}
          </ul>
        ) : weightKg != null ? (
          // only a weigh-in that day: it is a record, so no "Sin registros" message
          <WeightRow kg={weightKg} />
        ) : (
          <EmptyDay date={date} today={today} single={single} habit={single ? habits[0] : undefined} />
        )}
        {yesterdayOpen && date === addDays(today, -1) ? (
          <YesterdayMarks date={date} habits={habits.filter(plainHabit)} entries={entries} />
        ) : null}
      </div>
    </Sheet>
  );
}

function EmptyDay({
  date,
  today,
  single,
  habit,
}: {
  date: LocalDate;
  today: LocalDate;
  single: boolean;
  habit: CalendarHabitView | undefined;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const target = habit && single ? dayRegisterTarget(habit, date, today) : null;
  return (
    <div className="flex flex-col items-center gap-1 pb-4 pt-2 text-center">
      <p className="text-body font-medium text-ink">Sin registros este día</p>
      {target ? (
        target.needsCheckin ? (
          <button
            type="button"
            disabled={pending}
            onClick={() => {
              if (!habit) return;
              const id = habit.id;
              start(async () => {
                const r = await checkInOn(id, date);
                if (!r.ok) return setError(r.error);
                router.push(target.href);
              });
            }}
            className="inline-flex h-11 items-center text-small font-medium text-accent disabled:text-muted"
          >
            {target.label}
          </button>
        ) : (
          <OfflineLink href={target.href} className="inline-flex h-11 items-center text-small font-medium text-accent">
            {target.label}
          </OfflineLink>
        )
      ) : date === today ? (
        <OfflineLink href="/" className="inline-flex h-11 items-center text-small font-medium text-accent">
          Ir a Hoy para marcar
        </OfflineLink>
      ) : (
        <p className="text-small text-muted">
          {single && habit ? `No marcaste ${habit.name} este día.` : "No marcaste ningún hábito."}
        </p>
      )}
      {error ? (
        <p role="alert" className="text-small text-ink">
          {error}
        </p>
      ) : null}
    </div>
  );
}

function plainHabit(h: CalendarHabitView) {
  return !h.logType || h.logType === "none";
}

function YesterdayMarks({
  date,
  habits,
  entries,
}: {
  date: LocalDate;
  habits: CalendarHabitView[];
  entries: HabitDay[];
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  if (habits.length === 0) return null;
  return (
    <div className="flex flex-col gap-2 border-t border-line pt-3">
      <p className="text-small text-muted">Hasta el mediodía puedes marcar ayer.</p>
      {habits.map((h) => {
        const entry = entries.find((e) => e.habitId === h.id);
        const done = entry?.status === "done" && entry.photos.length === 0;
        return (
          <Button
            key={h.id}
            variant="secondary"
            disabled={pending}
            onClick={() =>
              start(async () => {
                const r = done ? await undoCheckIn(h.id, "yesterday") : await checkInOn(h.id, date);
                if (r.ok) router.refresh();
                setError(r.ok ? null : r.error);
              })
            }
          >
            {done ? `Deshacer ${h.name}` : `Marcar ${h.name}`}
          </Button>
        );
      })}
      {error ? (
        <p role="alert" className="text-small text-ink">
          {error}
        </p>
      ) : null}
    </div>
  );
}
