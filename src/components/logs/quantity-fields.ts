import { validateQuantityConfig, type QuantityConfig } from "@/domain/quantity";
import { parseTypedAmount, parseTypedAmountResult } from "@/lib/quantity-queue";

/** Rules of the quantity fields of the habit form (web and app). */
export type UnitKey = "ml" | "glasses" | "steps" | "km" | "times" | "minutes" | "custom";
export const UNITS: { key: UnitKey; label: string; make: () => Partial<QuantityConfig> & Pick<QuantityConfig, "unit" | "target" | "step"> }[] = [
  { key: "ml", label: "ml", make: () => ({ unit: "ml", target: 2000, step: 250, display: "base" }) },
  { key: "glasses", label: "Vasos", make: () => ({ unit: "ml", target: 2000, step: 250, display: "glasses", glassMl: 250 }) },
  { key: "steps", label: "Pasos", make: () => ({ unit: "steps", target: 8000, step: 1000, display: "base" }) },
  { key: "km", label: "km", make: () => ({ unit: "km", target: 5, step: 1, display: "base" }) },
  { key: "times", label: "Veces", make: () => ({ unit: "times", target: 3, step: 1, display: "base" }) },
  { key: "minutes", label: "Minutos", make: () => ({ unit: "minutes", target: 30, step: 10, display: "base" }) },
  { key: "custom", label: "Otra", make: () => ({ unit: "custom", target: 10, step: 1, display: "base" }) },
];

export const unitKeyOf = (c: QuantityConfig): UnitKey => (c.unit === "ml" && c.display === "glasses" ? "glasses" : c.unit);

/** The starting config of a unit, or null when it does not exist. */
export function unitConfig(key: UnitKey): QuantityConfig | null {
  const u = UNITS.find((x) => x.key === key);
  if (!u) return null;
  return { label: key === "custom" ? "" : null, glassMl: 250, display: "base", ...u.make() } as QuantityConfig;
}

/** An amount as its field shows it: glasses when that is the unit, comma decimals. */
export const fieldText = (n: number, c: QuantityConfig) =>
  String(c.display === "glasses" ? Math.round((n / c.glassMl) * 100) / 100 : n).replace(".", ",");

/** `lockedReason` shows only for a valid number below the locked value; other text gets the invalid-number message. */
export function quantityFieldErrors(value: QuantityConfig, target: string, step: string, minTarget: number, lockedReason: string | null | undefined) {
  const checked = validateQuantityConfig(value);
  const issue = (re: RegExp) => (!checked.ok && re.test(checked.error) ? checked.error : null);
  const typedTarget = parseTypedAmount(target, value);
  const targetParse = parseTypedAmountResult(target, value);
  const stepParse = parseTypedAmountResult(step, value);
  const belowLock = Boolean(lockedReason) && typedTarget !== null && typedTarget < minTarget;
  return {
    target: !targetParse.ok ? targetParse.error : belowLock ? (lockedReason ?? null) : issue(/meta debe|meta no/i),
    step: !stepParse.ok ? stepParse.error : issue(/suma rápida/i),
    glass: value.display === "glasses" ? issue(/vaso/i) : null,
    label: value.unit === "custom" ? issue(/unidad/i) : null,
  };
}
