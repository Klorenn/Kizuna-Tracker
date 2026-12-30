import { Fragment } from "react";
import Svg, { Line, Path } from "react-native-svg";
import { monthTicks, shortName, signedLabel } from "@/components/charts/comparison";
import type { MonthKey } from "@/domain/calendar";
import type { HabitColor } from "@/domain/habit-colors";
import { useTheme } from "../theme/ThemeProvider";
import { barHeight, barIn, barPath, columns } from "./geometry";
import { ChartText, Plot } from "./parts";

const PLOT = 96;

/**
 * One value per month, oldest first, the last (or `current`) month highlighted in the habit color. `null` draws no bar
 * (nothing to compare). Negative values hang below a baseline. With more than six months the values live only in the
 * accessible label (no room on top).
 */
export function ComparisonBars({ data, color, format, label, current, signed = false }: {
  data: { month: MonthKey; value: number | null }[];
  color: HabitColor;
  format: (n: number) => string;
  label: string;
  /** Highlighted month; defaults to the last one. */
  current?: MonthKey;
  /** Deltas: positive values get a "+". */
  signed?: boolean;
}) {
  const { colors, habitColor, isDark } = useTheme();
  const habit = habitColor(color);
  const fmt = signed ? (n: number) => signedLabel(n, format) : format;
  const highlight = current ?? data[data.length - 1]?.month;
  const values = data.map((d) => d.value ?? 0);
  const maxPos = Math.max(0, ...values);
  const span = maxPos + Math.max(0, ...values.map((v) => -v)) || 1;
  const up = values.some((v) => v < 0) ? Math.round((PLOT * maxPos) / span) : PLOT;
  const top = data.length > 6 ? 0 : 20;
  const base = top + up;
  const ticks = monthTicks(data.map((d) => d.month));
  return (
    <Plot label={`${label}: ${data.map((d) => `${shortName(d.month)} ${d.value === null ? "sin dato" : fmt(d.value)}`).join(", ")}`} height={top + PLOT + 21}>
      {(width) => {
        const cols = columns(data.length, width, 4);
        return (
          <>
            <Svg width={width} height={top + PLOT + 1} style={{ position: "absolute" }}>
              {data.map((d, i) => {
                const on = d.month === highlight;
                const v = d.value ?? 0;
                const bar = barIn(cols[i], 32);
                // the outline sits inside the bar, as the web's inset ring
                const box = on ? bar : { x: bar.x + 0.5, w: Math.max(0, bar.w - 1) };
                const d2 = barPath(box, v < 0 ? base + 1 : base, barHeight(v, span, PLOT), v < 0);
                return (
                  <Fragment key={d.month}>
                    {v !== 0 ? <Path d={d2} fill={habit} fillOpacity={on ? 1 : isDark ? 0.24 : 0.16} stroke={on ? undefined : habit} strokeWidth={on ? 0 : 1} /> : null}
                    <Line x1={cols[i].x} x2={cols[i].x + cols[i].w} y1={base + 0.5} y2={base + 0.5} stroke={colors.line} strokeWidth={1} />
                  </Fragment>
                );
              })}
            </Svg>
            {data.map((d, i) => {
              const on = d.month === highlight;
              return (
                <Fragment key={d.month}>
                  {top > 0 ? <ChartText at={cols[i]} top={0} spill={2} strong={on}>{d.value !== null ? fmt(d.value) : ""}</ChartText> : null}
                  <ChartText at={cols[i]} top={top + PLOT + 5} spill={8} strong={on} style={{ textTransform: "uppercase" }}>{ticks[i]}</ChartText>
                </Fragment>
              );
            })}
          </>
        );
      }}
    </Plot>
  );
}
