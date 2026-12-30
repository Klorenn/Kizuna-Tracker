import { shortName } from "@/components/charts/comparison";
import type { HabitColor } from "@/domain/habit-colors";
import { monthTick } from "@/lib/chart-labels";
import { useTheme } from "../theme/ThemeProvider";
import { CheckinBars } from "./CheckinBars";

/** Check-ins per month (`YYYY-MM`), bars in the habit color with the count on top. */
export function MonthlyBars({ data, color }: { data: { month: string; count: number }[]; color: HabitColor }) {
  const { habitColor } = useTheme();
  return (
    <CheckinBars
      tight={data.length > 6}
      label={`Check-ins por mes: ${data.map((d) => `${shortName(d.month)} ${d.count}`).join(", ")}`}
      columns={data.map((d) => ({ key: d.month, tick: monthTick(d.month, data.length), total: d.count, segments: [{ value: d.count, color: habitColor(color) }] }))}
    />
  );
}
