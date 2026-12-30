import Svg, { G, Path } from "react-native-svg";
import { useTheme } from "../theme/ThemeProvider";
import { CAT_ARM_L, CAT_ARM_R, CAT_BODY, type CatPath } from "./cat-paths.generated";

const W = 120.4;
const H = 135.45;

/** The still cat with its weights, in the accent colour (the animated one is `Cat`). Decorative. */
export function CatMark({ width = 140 }: { width?: number }) {
  const { colors } = useTheme();
  const paint = (paths: readonly CatPath[]) => paths.map(([d, c]) => <Path key={d} d={d} fill={colors[c]} />);
  return (
    <Svg width={width} height={(width * H) / W} viewBox={`0 0 ${W} ${H}`} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {paint(CAT_BODY)}
      <G transform="translate(14.67 19.75)">{paint(CAT_ARM_L)}</G>
      <G transform="translate(40.45 19.75)">{paint(CAT_ARM_R)}</G>
    </Svg>
  );
}
