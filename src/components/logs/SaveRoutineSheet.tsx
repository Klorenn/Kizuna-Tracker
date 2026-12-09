"use client";

import { Warning } from "@phosphor-icons/react";
import { useState, useTransition } from "react";
import { saveRoutine } from "@/app/(app)/registros/routine-actions";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Sheet } from "@/components/ui/Sheet";
import { dropArchived, ROUTINE_NAME_MAX, type Routine } from "@/domain/routines";
import { ROUTINE_ERRORS } from "@/lib/workout-copy";

/** Sheet that asks for a name and saves the workout's exercises as a routine. */
export function SaveRoutineSheet({
  open,
  exerciseIds,
  activeIds,
  onClose,
  onSaved,
}: {
  open: boolean;
  exerciseIds: string[];
  activeIds: ReadonlySet<string>;
  onClose: () => void;
  onSaved: (routine: Routine) => void;
}) {
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function close() {
    setName("");
    setError(null);
    onClose();
  }

  function save() {
    setError(null);
    const { ids } = dropArchived(exerciseIds, activeIds);
    if (ids.length === 0) return setError(ROUTINE_ERRORS.routine_empty);
    start(async () => {
      const r = await saveRoutine({ id: null, name, exerciseIds: ids });
      if (!r.ok) return setError(r.error);
      const saved: Routine = { id: r.id, name: name.trim(), exerciseIds: ids };
      setName("");
      onSaved(saved);
    });
  }

  return (
    <Sheet open={open} title="Guardar como rutina" onClose={close}>
      <Input
        label="Nombre de la rutina"
        value={name}
        maxLength={ROUTINE_NAME_MAX}
        placeholder="Pierna A"
        onChange={(e) => setName(e.target.value)}
      />
      {error ? (
        <p role="alert" className="flex items-start gap-[6px] text-small text-pretty text-ink">
          <Warning size={16} weight="light" className="mt-px shrink-0 text-alert" aria-hidden />
          {error}
        </p>
      ) : null}
      <div className="flex gap-2">
        <Button variant="secondary" onClick={close} disabled={pending}>
          Cancelar
        </Button>
        <Button onClick={save} disabled={pending}>
          Guardar
        </Button>
      </div>
    </Sheet>
  );
}
