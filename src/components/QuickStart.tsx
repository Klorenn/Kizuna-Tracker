"use client";

import { Plus } from "@phosphor-icons/react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { createHabit } from "@/app/(app)/habitos/actions";
import { ButtonLink } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Chip } from "@/components/ui/Chip";
import { PRESETS, presetDraft, type PresetKey } from "@/domain/presets";
import { QUICK_START_PRESETS } from "@/lib/first-day";

/**
 * Empty Hoy: one tap on a preset creates the habit through the same createHabit action as the form
 * (same validation, same free-plan limit), then Hoy refreshes with it ready to check in.
 */
export function QuickStart() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [busy, setBusy] = useState<PresetKey | null>(null);
  const [error, setError] = useState<string | null>(null);

  function pick(key: PresetKey) {
    if (pending) return;
    setError(null);
    setBusy(key);
    start(async () => {
      const result = await createHabit(presetDraft(key));
      if (!result.ok) {
        setBusy(null);
        return setError(result.error);
      }
      router.refresh();
    });
  }

  return (
    <Card className="flex flex-col gap-4 p-4">
      <div className="flex flex-col gap-1">
        <h2 className="text-[17px] font-semibold tracking-[-0.02em] text-ink">Elige tu primer hábito</h2>
        <p className="text-body text-muted">Un toque y listo. Algo pequeño basta para empezar.</p>
      </div>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Hábitos para empezar">
        {QUICK_START_PRESETS.map((key) => (
          <Chip
            key={key}
            aria-pressed={undefined}
            aria-label={`Empezar con ${PRESETS[key].name}`}
            disabled={pending}
            aria-busy={busy === key}
            className="disabled:opacity-60"
            onClick={() => pick(key)}
          >
            {PRESETS[key].name}
          </Chip>
        ))}
      </div>
      <p role="status" aria-live="polite" className={error ? "text-small text-ink" : "sr-only"}>
        {error ?? (pending ? "Creando tu hábito" : "")}
      </p>
      <ButtonLink href="/habitos/nuevo" variant="secondary">
        <Plus size={20} weight="light" aria-hidden />
        Crear el mío
      </ButtonLink>
    </Card>
  );
}
