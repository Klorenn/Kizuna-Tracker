import { Text, type TextProps, type TextStyle } from "react-native";
import { FONT } from "../theme/fonts";
import { useTheme } from "../theme/ThemeProvider";
import type { ThemeColors } from "../theme/theme";

/** The web's type scale (src/styles/tokens.css). */
export const TYPE = {
  display: { fontSize: 32, lineHeight: 37, letterSpacing: -0.64, fontFamily: FONT.semibold },
  heading: { fontSize: 28, lineHeight: 32, letterSpacing: -0.56, fontFamily: FONT.semibold },
  title: { fontSize: 22, lineHeight: 28, letterSpacing: -0.44, fontFamily: FONT.semibold },
  subtitle: { fontSize: 17, lineHeight: 23, letterSpacing: -0.34, fontFamily: FONT.semibold },
  body: { fontSize: 15, lineHeight: 22, fontFamily: FONT.regular },
  bodyMedium: { fontSize: 15, lineHeight: 22, fontFamily: FONT.medium },
  bodyStrong: { fontSize: 15, lineHeight: 22, fontFamily: FONT.semibold },
  small: { fontSize: 13, lineHeight: 19, fontFamily: FONT.regular },
  smallMedium: { fontSize: 13, lineHeight: 19, fontFamily: FONT.medium },
  /** section labels: Inter semibold 13 */
  section: { fontSize: 13, lineHeight: 17, fontFamily: FONT.semibold },
  label: { fontSize: 12, lineHeight: 16, fontFamily: FONT.regular },
  /** figures, times and handles */
  mono: { fontSize: 14, lineHeight: 20, fontFamily: FONT.monoMedium },
  monoSmall: { fontSize: 12, lineHeight: 16, fontFamily: FONT.monoMedium },
} as const satisfies Record<string, TextStyle>;

export type TxtProps = TextProps & { v?: keyof typeof TYPE; color?: keyof ThemeColors; center?: boolean };

/** All text of the app: a step of the type scale and a theme color by name. Never set fontWeight (see theme/fonts). */
export function Txt({ v = "body", color = "ink", center, style, ...props }: TxtProps) {
  const { colors } = useTheme();
  return <Text {...props} style={[TYPE[v], { color: colors[color] }, center && { textAlign: "center" }, style]} />;
}
