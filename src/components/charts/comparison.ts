import type { MonthKey } from "@/domain/calendar";

const SHORT = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];

/** "+40" for a positive value (deltas read as gains); zero and negatives as `format` gives them. */
export const signedLabel = (n: number, format: (n: number) => string): string =>
  n > 0 ? `+${format(n)}` : format(n);

/** "Nov" */
export const shortName = (m: MonthKey) => SHORT[Number(m.slice(5, 7)) - 1];

/**
 * Axis labels, one per month: all of them up to six months; beyond that every other month
 * (the last one always), each with its three-letter name so none is ambiguous. The rest stay
 * blank (the full list is in the accessible label and in each bar's tooltip).
 */
export function monthTicks(months: MonthKey[]): string[] {
  if (months.length <= 6) return months.map(shortName);
  return months.map((m, i) => ((months.length - 1 - i) % 2 === 0 ? shortName(m) : ""));
}
