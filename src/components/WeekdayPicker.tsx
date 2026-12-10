"use client";

import type { Weekday } from "@/domain/types";
import { ALL_WEEKDAYS, WEEKDAY_NAME, WEEKDAY_SHORT, toggleWeekday } from "@/domain/weekdays";

/** L M X J V S D toggle buttons (aria-pressed). The last day on cannot be turned off. */
export function WeekdayPicker({ value, onChange }: { value: readonly Weekday[]; onChange: (days: Weekday[]) => void }) {
  return (
    <div className="flex flex-col gap-1.5">
      <div role="group" aria-label="Días de la semana" className="flex justify-between gap-1">
        {ALL_WEEKDAYS.map((d) => {
          const on = value.includes(d);
          return (
            <button
              key={d}
              type="button"
              aria-label={WEEKDAY_NAME[d]}
              aria-pressed={on}
              onClick={() => onChange(toggleWeekday(value, d))}
              className={`flex size-11 items-center justify-center rounded-full text-[15px] font-medium transition-colors duration-[120ms] ${
                on ? "bg-accent text-on-accent" : "border border-outline-strong bg-surface text-muted"
              }`}
            >
              {WEEKDAY_SHORT[d]}
            </button>
          );
        })}
      </div>
      <p className="text-small text-muted">Los otros días descansa: no corta tu racha.</p>
    </div>
  );
}
