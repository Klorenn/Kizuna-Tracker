import { Image } from "expo-image";
import { useContext, useMemo } from "react";
import { useWindowDimensions, View } from "react-native";
import { SafeAreaInsetsContext } from "react-native-safe-area-context";
import { CITY_BACKGROUNDS, PRINT_BACKGROUNDS, type Background } from "@/lib/background";
import { SvgImage } from "../icons/svg";
import { useTheme } from "../theme/ThemeProvider";
import { publicAsset } from "../ui/Photo";
import { backdropXml } from "./backdrop-svg";
import { photoUri } from "./photo";
import { useLook } from "./store";

export const isPicture = (bg: Background) => bg === "foto" || PRINT_BACKGROUNDS.includes(bg) || CITY_BACKGROUNDS.includes(bg);

/** One background at a size: the settings tiles, and the page behind it all. */
export function BackgroundArt({ bg, width, height, preview = false }: { bg: Background; width: number; height: number; preview?: boolean }) {
  const { colors } = useTheme();
  const { photo } = useLook();
  const { accent, ink, paper } = colors;
  const xml = useMemo(() => (width > 0 && !isPicture(bg) ? backdropXml(bg, { accent, ink, paper, width, height, preview }) : null), [bg, accent, ink, paper, width, height, preview]);
  if (xml) return <SvgImage xml={xml} width={width} height={height} />;
  const uri = bg === "foto" ? (photo ? photoUri(photo) : null) : isPicture(bg) ? publicAsset(`/backgrounds/${preview ? "thumb/" : ""}${bg}.webp`) : null;
  return uri ? <Image source={{ uri }} style={{ width, height }} contentFit="cover" cachePolicy="disk" transition={0} accessible={false} /> : null;
}

/**
 * The chosen background behind a screen. Every screen draws the whole window from the same cached picture, so it stays
 * still while screens change. `under` is how far below the window's top the parent starts.
 */
export function Backdrop({ under = "window" }: { under?: "window" | "statusBar" }) {
  const { background, strength } = useTheme();
  const { width, height } = useWindowDimensions();
  const top = useContext(SafeAreaInsetsContext)?.top ?? 0;
  if (background === "liso") return null;
  return (
    <View testID="backdrop" pointerEvents="none" importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={{ position: "absolute", top: under === "statusBar" ? -top : 0, left: 0, width, height, opacity: (strength / 100) * (isPicture(background) ? 0.75 : 1) }}>
      <BackgroundArt bg={background} width={width} height={height} />
    </View>
  );
}
