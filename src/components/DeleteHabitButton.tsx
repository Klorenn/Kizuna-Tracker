"use client";

import { Trash, Warning } from "@phosphor-icons/react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { deleteHabit } from "@/app/(app)/habitos/actions";
import { assertOnline } from "@/lib/offline-copy";
import { Button } from "./ui/Button";
import { Checkbox } from "./ui/Checkbox";
import { Sheet } from "./ui/Sheet";

const danger = "text-alert-text! hover:bg-alert-soft!";

/**
 * Permanent delete behind a confirm sheet that needs an explicit "can't undo" checkbox.
 * `from: "habit"` is the habit's own page (the action redirects home); `"archived"` refreshes the list.
 */
export function DeleteHabitButton({
  habitId,
  name,
  from,
  compact = false,
}: {
  habitId: string;
  name: string;
  from: "habit" | "archived";
  /** A small inline button (list rows) instead of a full-width one. */
  compact?: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [understood, setUnderstood] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function close() {
    setOpen(false);
    setUnderstood(false);
  }

  function remove() {
    setError(null);
    if (!assertOnline(setError)) return;
    start(async () => {
      const r = await deleteHabit(habitId, from);
      if (!r.ok) {
        close();
        setError(r.error);
        return;
      }
      close();
      router.refresh();
    });
  }

  return (
    <div className={compact ? "flex shrink-0 flex-col items-end gap-1" : "flex flex-col gap-2"}>
      <Button
        variant="ghost"
        className={`${danger} ${compact ? "w-auto" : ""}`}
        aria-label={compact ? `Eliminar ${name}` : undefined}
        onClick={() => setOpen(true)}
      >
        <Trash size={20} weight="light" aria-hidden />
        {compact ? "Eliminar" : "Eliminar hábito"}
      </Button>
      {error ? (
        <p role="alert" className="flex items-center gap-1 text-small text-ink">
          <Warning size={16} weight="light" className="shrink-0 text-alert" aria-hidden />
          {error}
        </p>
      ) : null}
      <Sheet open={open} title="¿Eliminar este hábito para siempre?" onClose={close}>
        <p className="text-body text-muted">
          Se borran <span className="font-medium text-ink">{name}</span> y todos sus registros, fotos e historial. No se
          puede deshacer. Si solo quieres dejar de verlo, mejor archívalo: conserva tu historial.
        </p>
        <Checkbox
          label="Entiendo que no se puede deshacer"
          checked={understood}
          onChange={(e) => setUnderstood(e.target.checked)}
        />
        <Button variant="secondary" onClick={remove} disabled={!understood || pending} className="border-alert! text-alert-text! hover:bg-alert-soft! disabled:opacity-60">
          {pending ? "Eliminando…" : "Eliminar para siempre"}
        </Button>
        <Button variant="secondary" onClick={close}>
          Cancelar
        </Button>
      </Sheet>
    </div>
  );
}
