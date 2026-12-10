const MONTHS = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];

/**
 * X-axis label of a month bar. Up to 6 bars a three-letter name fits; 12 bars (Kizuna Plus) share ~300 px at
 * 375 px wide, so each column gets its initial ("E F M A M J J A S O N D"), centered under its own bar.
 */
export function monthTick(month: string, count: number): string {
  const name = MONTHS[Number(month.slice(5, 7)) - 1] ?? "";
  return count > 6 ? name.charAt(0) : name;
}

/** The stacked segment that carries the period total: the last series with a value (a 0 segment draws nothing). */
export function topSegmentId(row: Record<string, unknown>, ids: string[]): string | null {
  for (let i = ids.length - 1; i >= 0; i--) {
    const v = row[ids[i]];
    if (typeof v === "number" && v > 0) return ids[i];
  }
  return null;
}
