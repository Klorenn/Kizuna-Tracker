import { getISOWeek } from "date-fns";
import type { HabitColor } from "@/domain/habit-colors";
import { useTheme } from "../theme/ThemeProvider";
import { CheckinBars } from "./CheckinBars";

/** "S47" for the week that starts on that Monday. */
export const weekTick = (weekStart: string) => `S${getISOWeek(new Date(`${weekStart}T12:00:00Z`))}`;

/** Check-ins per week. Bars under the target are grey (outline-strong), the rest in the habit color. */
export function WeeklyBars({ data, target, color }: { data: { weekStart: string; count: number }[]; target: number; color: HabitColor }) {
  const { colors, habitColor } = useTheme();
  return (
    <CheckinBars
      label={`Check-ins por semana: ${data.map((d) => `${weekTick(d.weekStart)} ${d.count}`).join(", ")}`}
      columns={data.map((d) => ({
        key: d.weekStart,
        tick: weekTick(d.weekStart),
        total: d.count,
        segments: [{ value: d.count, color: d.count >= target ? habitColor(color) : colors.outlineStrong }],
      }))}
    />
  );
}
