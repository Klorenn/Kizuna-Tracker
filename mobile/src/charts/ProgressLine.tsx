import { View } from "react-native";
import Svg, { Circle, Line, Polyline } from "react-native-svg";
import { dayLabel } from "@/domain/calendar";
import type { HabitColor } from "@/domain/habit-colors";
import { formatKg } from "@/domain/logs";
import type { LocalDate } from "@/domain/types";
import { useTheme } from "../theme/ThemeProvider";
import { ChartEmpty, ChartText } from "./parts";

const W = 320;
const H = 140;
const PAD = 8;

const shortDate = (d: LocalDate) => {
  const [day, , month] = dayLabel(d).split(" ");
  return `${day} ${month.slice(0, 3)}`;
};

/** One point of the line: `bestKg` (weights) or `value` (any other measure, e.g. seconds per km). */
type Point = { date: LocalDate; bestKg?: number; value?: number };
const valueOf = (p: Point) => p.value ?? p.bestKg ?? 0;

/** Where each value goes in the 320 x 140 box. With `lowerIsBetter` the axis flips so an improvement climbs. */
export function linePoints(values: number[], lowerIsBetter = false): { x: number; y: number }[] {
  const min = Math.min(...values);
  const max = Math.max(...values);
  const w = W - PAD * 2;
  const h = H - PAD * 2;
  return values.map((v, i) => ({
    x: PAD + (values.length === 1 ? w / 2 : (w * i) / (values.length - 1)),
    y: max === min ? PAD + h / 2 : PAD + h - ((lowerIsBetter ? max - v : v - min) / (max - min)) * h,
  }));
}

/**
 * Best kg per session of one exercise, oldest first: a line in the habit color with a dot per session, the highest and
 * lowest on top, first and last dates below. Other measures pass `value` points and a `format`; with `lowerIsBetter`
 * (pace) the labels read "Mejor" (the lowest value) and "Más lento" (the highest).
 */
export function ProgressLine({ data, color, label, format = formatKg, lowerIsBetter = false }: { data: Point[]; color: HabitColor; label: string; format?: (n: number) => string; lowerIsBetter?: boolean }) {
  const { colors, habitColor } = useTheme();
  const habit = habitColor(color);
  const values = data.map(valueOf);
  if (data.length === 0 || !values.every(Number.isFinite)) return <ChartEmpty>Todavía no hay datos para el gráfico.</ChartEmpty>;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const pts = linePoints(values, lowerIsBetter);
  const last = pts.length - 1;
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={`${label}: ${data.map((d) => `${dayLabel(d.date)} ${format(valueOf(d))}`).join(", ")}`} style={{ gap: 4 }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
        <ChartText>{lowerIsBetter ? `Mejor ${format(min)}` : `Máx. ${format(max)}`}</ChartText>
        {max !== min ? <ChartText>{lowerIsBetter ? `Más lento ${format(max)}` : `Mín. ${format(min)}`}</ChartText> : null}
      </View>
      <View style={{ width: "100%", aspectRatio: W / H }}>
        <Svg width="100%" height="100%" viewBox={`0 0 ${W} ${H}`}>
          <Line x1={PAD} x2={W - PAD} y1={H - PAD} y2={H - PAD} stroke={colors.line} strokeWidth={1} />
          {last > 0 ? <Polyline points={pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ")} fill="none" stroke={habit} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" /> : null}
          {pts.map((p, i) => (
            <Circle key={i} cx={p.x} cy={p.y} r={i === last ? 4.5 : 3.5} fill={i === last ? habit : colors.surface} stroke={i === last ? colors.surface : habit} strokeWidth={2} />
          ))}
        </Svg>
      </View>
      <View style={{ flexDirection: "row", justifyContent: last > 0 ? "space-between" : "center" }}>
        <ChartText>{shortDate(data[0].date)}</ChartText>
        {last > 0 ? <ChartText>{shortDate(data[last].date)}</ChartText> : null}
      </View>
    </View>
  );
}
