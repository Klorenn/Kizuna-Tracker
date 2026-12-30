import { Fragment } from "react";
import Svg, { Path, Rect } from "react-native-svg";
import { EMPTY_CHART, hasChartValues } from "@/components/charts/empty";
import { useTheme } from "../theme/ThemeProvider";
import { barPath, checkinSlots, stack } from "./geometry";
import { ChartEmpty, ChartText, Plot } from "./parts";

const TOP = 18; // the total over the highest bar
const PLOT = 98;
const HEIGHT = 140;

export type CheckinColumn = { key: string; tick: string; total: number; segments: { value: number; color: string }[] };

/** The bars of the check-in charts: the total on top, the tick under it, one or more segments in each bar. */
export function CheckinBars({ label, columns, tight }: { label: string; columns: CheckinColumn[]; tight?: boolean }) {
  const { colors } = useTheme();
  const max = Math.max(...columns.map((c) => c.total));
  if (!hasChartValues(columns.map((c) => c.total))) return <ChartEmpty tall>{EMPTY_CHART}</ChartEmpty>;
  return (
    <Plot label={label} height={HEIGHT}>
      {(width) => {
        const slots = checkinSlots(columns.length, width, tight);
        return (
          <>
            <Svg width={width} height={TOP + PLOT} style={{ position: "absolute" }}>
              {columns.map((c, i) => {
                if (c.segments.length === 1) return c.total > 0 ? <Path key={c.key} d={barPath(slots[i].bar, TOP + PLOT, (c.total / max) * PLOT)} fill={c.segments[0].color} /> : null;
                return stack(c.segments.map((s) => s.value), max, PLOT).map((r, j) =>
                  r.h > 0 ? <Rect key={`${c.key}-${j}`} x={slots[i].bar.x} y={TOP + r.y} width={slots[i].bar.w} height={r.h} fill={c.segments[j].color} stroke={colors.surface} strokeWidth={1} /> : null,
                );
              })}
            </Svg>
            {columns.map((c, i) => (
              <Fragment key={c.key}>
                <ChartText at={slots[i].col} top={TOP + PLOT * (1 - c.total / max) - 18}>{c.total}</ChartText>
                <ChartText at={slots[i].col} top={TOP + PLOT + 6} spill={2} style={{ textTransform: "uppercase" }}>{c.tick}</ChartText>
              </Fragment>
            ))}
          </>
        );
      }}
    </Plot>
  );
}
