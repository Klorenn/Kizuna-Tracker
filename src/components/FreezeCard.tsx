"use client";

import { useNativeShell } from "@/components/NativeShell";
import { FREEZE_EXPLAINER, FREEZES_PLUS, freezesLeftCopy } from "@/domain/streak-freeze";

/** "Protector de racha": what is left this local month and how it works. Free users get the Plus line (as ColorRow does). */
export function FreezeCard({ left, allowance, plus }: { left: number; allowance: number; plus: boolean }) {
  const native = useNativeShell();
  return (
    <section aria-labelledby="freeze-title" className="flex items-start gap-3 rounded-lg border border-line bg-surface p-4">
      <span aria-hidden className="text-[22px] leading-none">
        ❄️
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <h2 id="freeze-title" className="text-body font-medium text-ink">
          {freezesLeftCopy(left)}
          <span className="sr-only"> de {allowance}</span>
        </h2>
        <p className="text-small text-muted">{FREEZE_EXPLAINER}</p>
        {!plus ? (
          <p className="text-small text-muted">
            Con Plus tienes {FREEZES_PLUS} al mes
            {native ? (
              <>
                {" · "}
                <a href="kizuna://app/premium" className="text-accent underline underline-offset-4">
                  Kizuna Plus
                </a>
              </>
            ) : (
              ", en la app Android"
            )}
            .
          </p>
        ) : null}
      </div>
    </section>
  );
}
