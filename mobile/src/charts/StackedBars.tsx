import { shortName } from "@/components/charts/comparison";
import type { HabitColor } from "@/domain/habit-colors";
import { monthTick } from "@/lib/chart-labels";
import { useTheme } from "../theme/ThemeProvider";
import { CheckinBars } from "./CheckinBars";
import { weekTick } from "./WeeklyBars";

type Row = { bucket: string; total: number } & Record<string, number | string>;
type Series = { id: string; name: string; color: HabitColor };

/**
 * All habits at once: one stacked bar per week (`bucket` = Monday) or month (`YYYY-MM`), each
 * segment in its habit color, the total on top. Segments are split by a surface-colored hairline.
 */
export function StackedBars({ rows, series, kind }: { rows: Row[]; series: Series[]; kind: "week" | "month" }) {
  const { habitColor } = useTheme();
  const name = (r: Row) => (kind === "week" ? weekTick(r.bucket) : shortName(r.bucket));
  return (
    <CheckinBars
      tight={rows.length > 6}
      label={`Check-ins por ${kind === "week" ? "semana" : "mes"}, todos los hábitos: ${rows.map((r) => `${name(r)} ${r.total}`).join(", ")}`}
      columns={rows.map((r) => ({
        key: r.bucket,
        tick: kind === "week" ? name(r) : monthTick(r.bucket, rows.length),
        total: r.total,
        segments: series.map((s) => ({ value: Number(r[s.id] ?? 0), color: habitColor(s.color) })),
      }))}
    />
  );
}
