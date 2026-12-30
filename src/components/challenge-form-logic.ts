import { formatCLP } from "@/domain/ledger";
import {
  MAX_FINE,
  STAKE_CATEGORIES,
  STAKE_NOTE_PRESET,
  stakeFromCategory,
  type OpenTerms,
  type StakeCategory,
} from "@/lib/challenge-form";

/** The stakes that are written (a consequence), not money. */
const WRITTEN: readonly StakeCategory[] = ["exercise", "food", "favor", "other"];

/** "2500" as the fine field shows it. */
export const fineText = (fine: string) => (fine ? new Intl.NumberFormat("es-CL").format(Number(fine)) : "");

/** What was typed, as digits; past the maximum the field keeps what it had. */
export function typedFine(text: string, current: string): string {
  const digits = text.replace(/\D/g, "").replace(/^0+/, "").slice(0, 8);
  return Number(digits) > MAX_FINE ? current : digits;
}

/** The note after choosing another stake: its starter text, empty for "Otra", else what was there. */
export function noteFor(next: StakeCategory, note: string): string {
  return STAKE_NOTE_PRESET[next] || (next === "other" ? "" : note);
}

/** Everything the stake block derives from its three fields. */
export function stakeView(category: StakeCategory, fine: string, note: string) {
  const fields = stakeFromCategory(category, category === "money" && fine ? Number(fine) : 0, note);
  return {
    fields,
    written: WRITTEN.includes(category),
    preset: STAKE_NOTE_PRESET[category],
    noteLabel: category === "other" ? "Consecuencia" : (STAKE_CATEGORIES.find((c) => c.value === category)?.label ?? "Consecuencia"),
    fineShown: fields.fineAmount > 0 ? formatCLP(fields.fineAmount) : "la multa",
    consequence: note.trim() || "la consecuencia",
  };
}
type StakeView = ReturnType<typeof stakeView>;

/** The receipt of a new challenge, in one sentence. */
export function newStakeLine(category: StakeCategory, v: StakeView, type: "daily" | "weekly", target: number): string {
  const who = type === "weekly" ? `Cada semana que alguien no llegue a ${target}` : "Cada día que alguien no cumpla";
  if (category === "none") return `${who}, queda anotado, pero nadie debe plata.`;
  if (v.written) return `${who}, la consecuencia es: ${v.consequence}.`;
  return `${who}, le debe ${v.fineShown} al otro. Si fallan los dos, se compensa.`;
}

/** The receipt of an edited challenge. */
export function editStakeLine(category: StakeCategory, v: StakeView): string {
  if (category === "none") return "Nadie debe plata.";
  return v.written ? `La consecuencia es: ${v.consequence}.` : `La multa es ${v.fineShown}. Si fallan los dos, se compensa.`;
}

/** The open challenges as the rows of "Sub-reto". */
export function subRetoOptions(openTerms: Record<string, OpenTerms>, friends: readonly { id: string; name: string; username: string }[]) {
  return Object.entries(openTerms).map(([id, terms]) => {
    const friend = friends.find((f) => f.id === id);
    return {
      id: terms.id,
      name: terms.title ?? friend?.name ?? "Tu amigo",
      username: friend?.username ?? "",
      friendName: friend?.name ?? "",
      terms,
    };
  });
}
