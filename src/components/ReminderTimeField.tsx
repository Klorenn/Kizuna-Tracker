"use client";

import { X } from "@phosphor-icons/react";
import { Input } from "./ui/Input";

/**
 * Habit form: an optional time of day for this habit's own reminder ("Te falta Leer hoy"). Empty
 * means the habit stays in the daily reminder.
 */
export function ReminderTimeField({ value, onChange }: { value: string | null; onChange: (v: string | null) => void }) {
  return (
    <Input
      id="habit-reminder-time"
      label="Recordatorio (opcional)"
      type="time"
      value={value ?? ""}
      onChange={(e) => onChange(e.target.value ? e.target.value.slice(0, 5) : null)}
      helper={value ? "Te avisamos a esa hora si aún no lo marcas." : "Sin hora, entra en tu recordatorio diario."}
      trailing={
        value ? (
          <button
            type="button"
            aria-label="Quitar recordatorio"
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
