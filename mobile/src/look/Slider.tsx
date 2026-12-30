import { useRef, useState } from "react";
import { PanResponder, View } from "react-native";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";
import { useTheme } from "../theme/ThemeProvider";
import { Txt } from "../ui";

const KNOB = 26;

/** A range input: drag or tap; TalkBack moves it one step. `track` paints the bar with those colours. */
export function Slider({ label, value, min, max, step, shown, onChange, track }: { label: string; value: number; min: number; max: number; step: number; /** the value in words, at the end */ shown?: string; onChange: (v: number) => void; track?: readonly string[] }) {
  const { colors } = useTheme();
  const [width, setWidth] = useState(0);
  const clamp = (v: number) => Math.min(max, Math.max(min, Math.round((v - min) / step) * step + min));
  const live = useRef({ value, move: (_x: number) => {} });
  live.current = {
    value,
    move: (x) => {
      const next = clamp(min + (Math.min(1, Math.max(0, (x - KNOB / 2) / Math.max(1, width - KNOB)))) * (max - min));
      if (next !== live.current.value) onChange((live.current.value = next));
    },
  };
  const start = useRef(0);
  const pan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false, // the sheet behind must not take the drag to scroll
      onPanResponderGrant: (e) => live.current.move((start.current = e.nativeEvent.locationX)),
      onPanResponderMove: (_e, g) => live.current.move(start.current + g.dx),
    }),
  ).current;
  const at = ((value - min) / (max - min)) * Math.max(0, width - KNOB);
  return (
    <View style={{ minHeight: 44, flexDirection: "row", alignItems: "center", gap: 12 }}>
      <View
        {...pan.panHandlers}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={label}
        accessibilityValue={{ min, max, now: value, text: shown }}
        accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
        onAccessibilityAction={(e) => onChange(clamp(value + (e.nativeEvent.actionName === "increment" ? step : -step)))}
        onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
        style={{ flex: 1, height: 44, justifyContent: "center" }}
      >
        {/* no child takes the touch: locationX is always measured from the bar */}
        <View pointerEvents="none" style={{ height: track ? 14 : 6, borderRadius: 7, overflow: "hidden", backgroundColor: colors.line }}>
          {track ? (
            <Svg width="100%" height="100%">
              <Defs><LinearGradient id="t">{track.map((c, i) => <Stop key={i} offset={i / (track.length - 1)} stopColor={c} />)}</LinearGradient></Defs>
              <Rect width="100%" height="100%" fill="url(#t)" />
            </Svg>
          ) : <View style={{ width: at + KNOB / 2, height: 6, backgroundColor: colors.accent }} />}
        </View>
        <View pointerEvents="none" style={{ position: "absolute", left: at, width: KNOB, height: KNOB, borderRadius: KNOB / 2, borderWidth: track ? 3 : 0, borderColor: colors.onMedia, backgroundColor: track ? "transparent" : colors.accent, elevation: track ? 0 : 2 }} />
      </View>
      {shown ? <Txt v="small" color="muted" style={{ width: 96, textAlign: "right" }}>{shown}</Txt> : null}
    </View>
  );
}
