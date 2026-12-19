import { HABIT_ICONS, type IconKey } from "@/domain/presets";
import type { GroupCommitment, GroupReto, GroupSummary } from "@/lib/groups-contract";

/** Icon keys come from the database: anything unexpected renders as the default. */
export function toGroupIcon(value: string): IconKey {
  return (HABIT_ICONS as readonly string[]).includes(value) ? (value as IconKey) : "target";
}

/** "<compromiso> · N por semana" ("todos los días" for 7), plus " · con foto" when required. */
export function commitmentLine(c: GroupCommitment): string {
  const times = c.targetPerWeek === 7 ? "todos los días" : `${c.targetPerWeek} por semana`;
  return `${c.name} · ${times}${c.requiresPhoto ? " · con foto" : ""}`;
}

export function memberCountLabel(n: number): string {
  return n === 1 ? "1 miembro" : `${n} miembros`;
}

const UNIT_WORD: Record<string, [string, string]> = {
  ml: ["ml", "ml"],
  steps: ["paso", "pasos"],
  km: ["km", "km"],
  times: ["vez", "veces"],
  minutes: ["min", "min"],
};

/** The unit word for a displayed amount: "paso(s)", the custom label, or the unit itself. */
export function unitWord(unit: string, amount: number, label?: string | null): string {
  if (unit === "custom") return label ?? "";
  const pair = UNIT_WORD[unit];
  if (!pair) return unit;
  return pair[amount === 1 ? 0 : 1];
}

/** One line for a live reto on the invitation. */
export function retoLine(reto: GroupReto): string {
  if (reto.kind === "marca") {
    return commitmentLine({ name: reto.name, icon: reto.icon, targetPerWeek: reto.targetPerWeek, requiresPhoto: reto.requiresPhoto });
  }
  const unit = unitWord(reto.quantity.unit, reto.quantity.target, reto.quantity.label);
  return `${reto.name} · ${reto.quantity.target} ${unit} por día`;
}

/** The retos a list card shows: every one, or the first two and "y N más". */
export function cardRetoLines(retos: readonly GroupReto[]): string[] {
  if (retos.length <= 2) return retos.map(retoLine);
  return [...retos.slice(0, 2).map(retoLine), `y ${retos.length - 2} más`];
}

/** The text lines of a group card. `streak` is null at 0 (the line is hidden). */
export function cardLines(g: GroupSummary): { retos: string[]; hoy: string; streak: string | null } {
  const retos = g.retos.length > 0 ? cardRetoLines(g.retos) : [commitmentLine(g.commitment)];
  return {
    retos,
    hoy: `Hoy: ${g.alDiaCount} de ${g.countedCount} al día`,
    streak: g.streak > 0 ? `Racha del grupo: ${g.streak} ${g.streak === 1 ? "semana" : "semanas"}` : null,
  };
}
