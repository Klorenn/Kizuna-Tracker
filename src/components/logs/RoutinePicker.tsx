"use client";

import { OfflineLink } from "@/components/OfflineLink";
import { Sheet } from "@/components/ui/Sheet";
import type { Routine } from "@/domain/routines";

export const routineCountLabel = (n: number) => `${n} ${n === 1 ? "ejercicio" : "ejercicios"}`;

/** Body of the picker (the Sheet portals after mount, so this is what tests render). */
export function RoutineList({
  routines,
  exerciseCount,
  onPick,
}: {
  routines: Routine[];
  exerciseCount: (r: Routine) => number;
  onPick: (r: Routine) => void;
}) {
  return (
    <>
      {routines.length === 0 ? (
        <p className="text-body text-muted">Aún no tienes rutinas.</p>
      ) : (
        <ul className="flex flex-col">
          {routines.map((r) => (
            <li key={r.id}>
              <button
                type="button"
                onClick={() => onPick(r)}
                className="flex min-h-11 w-full min-w-0 items-center gap-2 rounded-md py-2 text-left text-body text-ink hover:bg-field"
              >
                <span className="min-w-0 flex-1 truncate">{r.name}</span>
                <span className="shrink-0 text-small text-muted">{routineCountLabel(exerciseCount(r))}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <OfflineLink
        href="/habitos/rutinas"
        className="inline-flex h-11 items-center self-start rounded-md px-3 text-body font-medium text-accent hover:bg-accent-soft"
      >
        Administrar rutinas
      </OfflineLink>
    </>
  );
}

/** Sheet to start an empty workout from one of the user's routines. */
export function RoutinePicker({
  open,
  routines,
  exerciseCount,
  onClose,
  onPick,
}: {
  open: boolean;
  routines: Routine[];
  exerciseCount: (r: Routine) => number;
  onClose: () => void;
  onPick: (r: Routine) => void;
}) {
  return (
    <Sheet open={open} title="Elegir rutina" onClose={onClose}>
      <RoutineList routines={routines} exerciseCount={exerciseCount} onPick={onPick} />
    </Sheet>
  );
}
