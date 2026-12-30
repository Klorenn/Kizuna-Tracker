import Svg, { Circle, Line, Path } from "react-native-svg";
import { entryDateLabel, weightAlt } from "@/components/profile/body-view";
import type { WeightEntry } from "@/domain/body";
import type { LocalDate } from "@/domain/types";
import { useTheme } from "../theme/ThemeProvider";
import { monotonePath } from "./geometry";
import { ChartText, Plot } from "./parts";

const TOP = 8;
const PLOT = 162;
const LEFT = 36; // the kg labels
const PAD = 12;
/** Past this many points the dots would touch: the line alone reads better. */
const DOT_LIMIT = 45;
const toDay = (d: LocalDate) => Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8, 10))) / 86_400_000;

/** Whole kg around the data (one of air at each side) and the three grid lines. */
export function weightScale(kgs: number[]): { lo: number; hi: number; ticks: number[] } {
  const lo = Math.floor(Math.min(...kgs)) - 1;
  const hi = Math.ceil(Math.max(...kgs)) + 1;
  return { lo, hi, ticks: [...new Set([lo, Math.round((lo + hi) / 2), hi])] };
}

/** Private weight over time (kg). `data` is oldest first; the dates sit under the first and last point, kg on the left. */
export function WeightLine({ data, today }: { data: WeightEntry[]; today: LocalDate }) {
  const { colors } = useTheme();
  if (data.length === 0) return null;
  const { lo, hi, ticks } = weightScale(data.map((e) => e.kg));
  const y = (kg: number) => TOP + PLOT * (1 - (kg - lo) / (hi - lo));
  const first = toDay(data[0].date);
  const days = toDay(data[data.length - 1].date) - first;
  return (
    <Plot label={weightAlt(data, today)} height={200}>
      {(width) => {
        const x0 = LEFT + PAD;
        const room = Math.max(0, width - x0 - PAD * 2);
        const pts = data.map((e) => ({ x: days === 0 ? x0 + room / 2 : x0 + (room * (toDay(e.date) - first)) / days, y: y(e.kg) }));
        const under = { x: x0, w: room };
        return (
          <>
            <Svg width={width} height={TOP + PLOT + 4} style={{ position: "absolute" }}>
              {ticks.map((t) => <Line key={t} x1={LEFT} x2={width - PAD} y1={y(t)} y2={y(t)} stroke={colors.line} strokeWidth={1} />)}
              {pts.length > 1 ? <Path d={monotonePath(pts)} fill="none" stroke={colors.accent} strokeWidth={2} /> : null}
              {pts.length <= DOT_LIMIT ? pts.map((p, i) => <Circle key={i} cx={p.x} cy={p.y} r={3} fill={colors.accent} stroke={colors.surface} strokeWidth={1} />) : null}
            </Svg>
            {ticks.map((t) => <ChartText key={t} at={{ x: 0, w: LEFT - 8 }} top={y(t) - 8} style={{ textAlign: "right" }}>{t}</ChartText>)}
            <ChartText at={under} top={TOP + PLOT + 10} style={days > 0 ? { textAlign: "left" } : null}>{entryDateLabel(data[0].date, today)}</ChartText>
            {days > 0 ? <ChartText at={under} top={TOP + PLOT + 10} style={{ textAlign: "right" }}>{entryDateLabel(data[data.length - 1].date, today)}</ChartText> : null}
          </>
        );
      }}
    </Plot>
  );
}
