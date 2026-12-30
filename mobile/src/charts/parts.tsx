import { useState, type ReactNode } from "react";
import { useWindowDimensions, View, type StyleProp, type TextStyle, type ViewStyle } from "react-native";
import { FONT } from "../theme/fonts";
import { Txt } from "../ui/Txt";
import type { Slot } from "./geometry";

/** Screen margins (20) and card padding (16) at both sides: the usual room, right from the first frame. */
const OUTSIDE = 74;

/** The frame of a chart: one image for a screen reader, `children` drawn with its real width. */
export function Plot({ label, height, children }: { label: string; height: number; children: (width: number) => ReactNode }) {
  const screen = useWindowDimensions().width;
  const [width, setWidth] = useState(Math.max(0, screen - OUTSIDE));
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={label} onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={{ height, alignSelf: "stretch" }}>
      {children(width)}
    </View>
  );
}

/** Mono 13 of every chart. `at` centers it over a column, a little wider than it so a long value is not cut. */
export function ChartText({ children, at, top, strong = false, spill = 0, style }: { children: ReactNode; at?: Slot; top?: number; strong?: boolean; spill?: number; style?: StyleProp<TextStyle> }) {
  const place: ViewStyle | null = at ? { position: "absolute", top, left: at.x - spill, width: at.w + spill * 2 } : null;
  return (
    <Txt
      numberOfLines={1}
      maxFontSizeMultiplier={1.15}
      color={strong ? "ink" : "muted"}
      center={at !== undefined}
      style={[{ fontSize: 13, lineHeight: 16, fontFamily: strong ? FONT.monoMedium : FONT.mono }, place, style]}
    >
      {children}
    </Txt>
  );
}

/** What a chart says when it has nothing to draw. */
export const ChartEmpty = ({ children, tall = false }: { children: string; tall?: boolean }) => (
  <Txt v="small" color="muted" center={tall} style={tall ? { paddingVertical: 24 } : null}>{children}</Txt>
);
