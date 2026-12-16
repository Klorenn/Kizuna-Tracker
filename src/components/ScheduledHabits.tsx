import { CaretRight } from "@phosphor-icons/react/dist/ssr";
import { OfflineLink } from "@/components/OfflineLink";
import { startLabel } from "@/domain/habit-start";
import type { IconKey } from "@/domain/presets";
import { HabitIcon } from "./habit-icon";
import { Card } from "./ui/Card";

export type ScheduledHabit = { id: string; name: string; icon: string; starts_on: string };

/** Hoy: habits created with a future start day. Each row opens its editor (change the day, start now, delete). */
export function ScheduledHabits({ habits, today }: { habits: ScheduledHabit[]; today: string }) {
  if (habits.length === 0) return null;
  return (
    <section className="flex flex-col gap-2">
      <p className="section-label text-muted">Programados</p>
      <Card className="px-4 py-1">
        <ul className="divide-y divide-line">
          {habits.map((h) => (
            <li key={h.id}>
              <OfflineLink href={`/habitos/${h.id}/editar`} className="flex min-h-14 items-center gap-3 py-2">
                <HabitIcon name={h.icon as IconKey} />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-body font-medium text-ink">{h.name}</span>
                  <span className="text-small text-muted">{startLabel(h.starts_on, today)}</span>
                </span>
                <CaretRight size={18} weight="light" className="shrink-0 text-muted" aria-hidden />
              </OfflineLink>
            </li>
          ))}
        </ul>
      </Card>
    </section>
  );
}
