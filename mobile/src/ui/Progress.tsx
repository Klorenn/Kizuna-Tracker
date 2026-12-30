import { View } from "react-native";
import Svg, { Circle } from "react-native-svg";
import { useTheme } from "../theme/ThemeProvider";
import { Txt } from "./Txt";

const clamp = (n: number) => Math.max(0, Math.min(100, Math.round(n)));

/** Ring with its percentage inside. */
export function ProgressRing({ value, size = 36, color, label }: { value: number; size?: number; color?: string; label?: string }) {
  const { colors } = useTheme();
  const pct = clamp(value);
  const c = 2 * Math.PI * 16;
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={label ?? `${pct}% completado`} style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
      <Svg width={size} height={size} viewBox="0 0 36 36" style={{ position: "absolute", transform: [{ rotate: "-90deg" }] }}>
        <Circle cx={18} cy={18} r={16} fill="none" strokeWidth={4} stroke={colors.field} />
        {pct > 0 ? <Circle cx={18} cy={18} r={16} fill="none" strokeWidth={4} strokeLinecap="round" stroke={color ?? colors.accent} strokeDasharray={`${c}`} strokeDashoffset={c * (1 - pct / 100)} /> : null}
      </Svg>
      <Txt v="section" style={{ fontSize: Math.max(9, size * 0.27), lineHeight: size * 0.4 }}>{`${pct}%`}</Txt>
    </View>
  );
}

/** Straight bar, 6 px. */
export function ProgressBar({ value, color, label, height = 6 }: { value: number; color?: string; label?: string; height?: number }) {
  const { colors } = useTheme();
  const pct = clamp(value);
  return (
    <View accessible accessibilityRole="progressbar" accessibilityLabel={label} accessibilityValue={{ min: 0, max: 100, now: pct }} style={{ height, borderRadius: height / 2, overflow: "hidden", backgroundColor: colors.field }}>
      <View style={{ width: `${pct}%`, height, borderRadius: height / 2, backgroundColor: color ?? colors.accent }} />
    </View>
  );
}
