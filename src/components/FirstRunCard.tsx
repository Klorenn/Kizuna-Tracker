"use client";

import { CheckCircle, Circle, X } from "@phosphor-icons/react";
import { useEffect, useState } from "react";
import { OfflineLink } from "@/components/OfflineLink";
import { Card } from "@/components/ui/Card";
import { IconButton } from "@/components/ui/IconButton";
import { FIRST_RUN_DISMISSED_KEY, showFirstRun, type FirstRunStep } from "@/lib/first-run";

function readDismissed(): string | null {
  try {
    return localStorage.getItem(FIRST_RUN_DISMISSED_KEY);
  } catch {
    return null;
  }
}

/** Hoy: "Empieza con Kizuna", three steps checked from real data. Hidden when all done or dismissed. */
export function FirstRunCard({ steps }: { steps: FirstRunStep[] }) {
  // null until mounted: localStorage decides, so someone who dismissed it never sees a flash
  const [visible, setVisible] = useState<boolean | null>(null);
  useEffect(() => setVisible(showFirstRun(steps, readDismissed())), [steps]);
  if (!visible) return null;

  function dismiss() {
    try {
      localStorage.setItem(FIRST_RUN_DISMISSED_KEY, "1");
    } catch {
      // private mode: hidden for this visit only
    }
    setVisible(false);
  }

  const done = steps.filter((s) => s.done).length;
  return (
    <Card className="p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="flex flex-col gap-0.5">
          <p className="text-[17px] font-semibold tracking-[-0.02em] text-ink">Empieza con Kizuna</p>
          <p className="text-small text-muted">
            {done} de {steps.length} listos
          </p>
        </div>
        <IconButton label="Ocultar" onClick={dismiss}>
          <X size={20} weight="light" aria-hidden />
        </IconButton>
      </div>
      <ul className="mt-2 flex flex-col">
        {steps.map((s) => (
          <li key={s.key}>
            {s.done ? (
              <span className="flex min-h-11 items-center gap-3 text-body text-muted line-through">
                <CheckCircle size={20} weight="fill" className="shrink-0 text-accent" aria-hidden />
                <span>
                  {s.label}
                  <span className="sr-only"> (hecho)</span>
                </span>
              </span>
            ) : (
              <OfflineLink href={s.href} className="flex min-h-11 items-center gap-3 text-body text-ink">
                <Circle size={20} weight="light" className="shrink-0 text-muted" aria-hidden />
                {s.label}
              </OfflineLink>
            )}
          </li>
        ))}
      </ul>
    </Card>
  );
}
