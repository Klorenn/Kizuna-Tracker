"use client";

import { X } from "@phosphor-icons/react";
import { startBounds, startLabel, startsOnError } from "@/domain/habit-start";
import { Input } from "./ui/Input";

/**
 * Habit form: an optional future day for the habit to start on. Until then it stays out of Hoy and
 * counts for nothing. Empty means it starts today.
 */
export function StartDateField({
  value,
  today,
  onChange,
}: {
  value: string | null;
  /** The owner's local today (yyyy-MM-dd). */
  today: string;
  onChange: (v: string | null) => void;
}) {
  const { min, max } = startBounds(today);
  const error = startsOnError(value, today);
  return (
    <Input
      id="habit-starts-on"
      label="Fecha de inicio (opcional)"
      type="date"
      min={min}
      max={max}
      value={value ?? ""}
      onChange={(e) => onChange(e.target.value || null)}
      error={error}
      helper={
        value && !error
          ? `${startLabel(value, today)}. Hasta ese día no aparece en Hoy ni cuenta para tu racha.`
          : "Sin fecha, empieza hoy."
      }
      trailing={
        value ? (
          <button
            type="button"
            aria-label="Quitar fecha de inicio"
            onClick={() => onChange(null)}
            className="-mr-2 flex size-11 shrink-0 items-center justify-center text-muted hover:text-ink"
          >
            <X size={18} weight="light" aria-hidden />
          </button>
        ) : null
      }
    />
  );
}
