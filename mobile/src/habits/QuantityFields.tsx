import { useRef, useState } from "react";
import { View } from "react-native";
import { UNITS, fieldText, quantityFieldErrors, unitConfig, unitKeyOf, type UnitKey } from "@/components/logs/quantity-fields";
import { MAX_QUANTITY_LABEL, type QuantityConfig } from "@/domain/quantity";
import { goalIssue, parseTypedAmount, resolveTarget, type GoalIssue } from "@/lib/quantity-queue";
import { Chip, ChipRow, Input, Txt } from "../ui";

/**
 * Unit, label, daily goal, glass size and quick add of a quantity habit. A field that does not parse is sent as NaN, so the
 * draft is refused instead of saving stale data. `lockedReason` (the habit is in a challenge): fixed unit, the goal can only go up.
 */
export function QuantityFields({ value, onChange, lockedReason, onGoalIssue }: {
  value: QuantityConfig; onChange: (next: QuantityConfig) => void; lockedReason?: string | null; onGoalIssue?: (issue: GoalIssue) => void;
}) {
  const unitKey = unitKeyOf(value);
  const locked = Boolean(lockedReason);
  const minTarget = useRef(value.target).current;
  const lockedMin = locked ? minTarget : null;
  const [target, setTarget] = useState(fieldText(value.target, value));
  const [step, setStep] = useState(fieldText(value.step, value));
  const [glass, setGlass] = useState(String(value.glassMl));
  const emit = (patch: Partial<QuantityConfig>) => onChange({ ...value, ...patch });

  function pickUnit(key: UnitKey) {
    const next = locked || key === unitKey ? null : unitConfig(key);
    if (!next) return;
    setTarget(fieldText(next.target, next));
    setStep(fieldText(next.step, next));
    setGlass(String(next.glassMl));
    onGoalIssue?.(null);
    onChange(next);
  }
  function editTarget(raw: string) {
    setTarget(raw);
    onGoalIssue?.(goalIssue(raw, value, lockedMin));
    emit({ target: resolveTarget(raw, value, lockedMin) });
  }
  function editStep(raw: string) {
    setStep(raw);
    emit({ step: parseTypedAmount(raw, value) ?? NaN });
  }
  function editGlass(raw: string) {
    setGlass(raw);
    const glassMl = /^\d+$/.test(raw.trim()) ? Number(raw.trim()) : NaN;
    // the goal and the step keep their typed value in glasses: read them again with the new size
    const next = { ...value, glassMl };
    onGoalIssue?.(goalIssue(target, next, lockedMin));
    emit({ glassMl, target: resolveTarget(target, next, lockedMin), step: parseTypedAmount(step, next) ?? NaN });
  }

  const errors = quantityFieldErrors(value, target, step, minTarget, lockedReason);
  const glasses = value.display === "glasses" ? " (vasos)" : "";
  return (
    <View style={{ gap: 16 }}>
      <View style={{ gap: 8 }}>
        <Txt v="small">Unidad</Txt>
        <ChipRow>
          {UNITS.map((u) => <Chip key={u.key} label={u.label} selected={u.key === unitKey} disabled={locked} onPress={() => pickUnit(u.key)} />)}
        </ChipRow>
      </View>
      {value.unit === "custom" ? (
        <Input label="Nombre de la unidad" maxLength={MAX_QUANTITY_LABEL} autoComplete="off" editable={!locked} value={value.label ?? ""} onChangeText={(label) => emit({ label })} error={errors.label} helper="Hasta 12 caracteres, por ejemplo «páginas»." />
      ) : null}
      <Input label={`Meta diaria${glasses}`} mono keyboardType="decimal-pad" value={target} onChangeText={editTarget} error={errors.target} />
      {glasses ? <Input label="Tamaño del vaso (ml)" mono keyboardType="number-pad" value={glass} onChangeText={editGlass} error={errors.glass} /> : null}
      <Input label={`Suma rápida${glasses}`} mono keyboardType="decimal-pad" value={step} onChangeText={editStep} error={errors.step} />
      {locked ? <Txt v="small" color="muted">{lockedReason}</Txt> : null}
    </View>
  );
}
