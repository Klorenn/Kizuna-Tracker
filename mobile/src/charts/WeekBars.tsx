import { Fragment } from "react";
import Svg, { Line, Path } from "react-native-svg";
import type { HabitColor } from "@/domain/habit-colors";
import type { LocalDate } from "@/domain/types";
import { useTheme } from "../theme/ThemeProvider";
import { barHeight, barIn, barPath, columns } from "./geometry";
import { ChartEmpty, ChartText, Plot } from "./parts";
import { weekTick } from "./WeeklyBars";

const TOP = 20;
const PLOT = 96;

/**
 * One bar per Monday-start week of a month (the first and last are clipped to the month), in the habit color with the
 * value on top and "S47" under it. Zero weeks draw no bar; all zeros read as an empty chart.
 */
export function WeekBars({ data, color, format, label }: { data: { weekStart: LocalDate; value: number }[]; color: HabitColor; format: (n: number) => string; label: string }) {
  const { colors, habitColor } = useTheme();
  const rows = data.map((d) => ({ key: d.weekStart, tick: weekTick(d.weekStart), value: Number.isFinite(d.value) ? d.value : 0 }));
  const max = Math.max(0, ...rows.map((r) => r.value));
  if (max === 0) return <ChartEmpty>Sin datos en las semanas de este mes.</ChartEmpty>;
  return (
    <Plot label={`${label}: ${rows.map((r) => `${r.tick} ${format(r.value)}`).join(", ")}`} height={TOP + PLOT + 21}>
      {(width) => {
        const cols = columns(rows.length, width, 8);
        return (
          <>
            <Svg width={width} height={TOP + PLOT + 1} style={{ position: "absolute" }}>
              {rows.map((r, i) => (
                <Fragment key={r.key}>
                  {r.value > 0 ? <Path d={barPath(barIn(cols[i], 32), TOP + PLOT, barHeight(r.value, max, PLOT))} fill={habitColor(color)} /> : null}
                  <Line x1={cols[i].x} x2={cols[i].x + cols[i].w} y1={TOP + PLOT + 0.5} y2={TOP + PLOT + 0.5} stroke={colors.line} strokeWidth={1} />
                </Fragment>
              ))}
            </Svg>
            {rows.map((r, i) => (
              <Fragment key={r.key}>
                <ChartText at={cols[i]} top={0} spill={3}>{r.value > 0 ? format(r.value) : ""}</ChartText>
                <ChartText at={cols[i]} top={TOP + PLOT + 5}>{r.tick}</ChartText>
              </Fragment>
            ))}
          </>
        );
      }}
    </Plot>
  );
}
