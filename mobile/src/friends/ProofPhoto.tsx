import { Image } from "expo-image";
import { useState, type ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";
import { PhosphorIcon } from "../icons/svg";
import { useTheme } from "../theme/ThemeProvider";
import { Txt, usePhotoZoom } from "../ui";

/**
 * A proof photo with its text over a scrim; tapping it opens it. Its signed URL lasts 5 minutes and changes on every read,
 * so the image is cached by its path: it does not download again, and the saved copy still shows it without network.
 */
export function ProofPhoto({ uri, label, height, children }: { uri: string | null; label: string; height: number; children: ReactNode }) {
  const { colors, radius } = useTheme();
  const zoom = usePhotoZoom();
  const [broken, setBroken] = useState<string | null>(null);
  const key = uri?.split("?")[0];
  const open = async () => {
    if (!uri || !key) return;
    const saved = await Image.getCachePathAsync(key).catch(() => null);
    zoom({ uri: saved ? `file://${saved}` : uri, label });
  };
  return (
    <View style={{ height, overflow: "hidden", justifyContent: "flex-end", gap: 2, padding: 14, borderRadius: radius.md, backgroundColor: colors.media }}>
      {uri && broken !== uri ? (
        <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={() => void open()} style={StyleSheet.absoluteFill}>
          <Image source={{ uri, cacheKey: key }} recyclingKey={key} contentFit="cover" cachePolicy="disk" onError={() => setBroken(uri)} style={{ flex: 1 }} />
        </Pressable>
      ) : (
        <View style={[StyleSheet.absoluteFill, { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, paddingBottom: 32 }]}>
          <PhosphorIcon name="image-broken" size={18} color={colors.onMedia} />
          <Txt v="small" color="onMedia">Foto no disponible</Txt>
        </View>
      )}
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <Svg width="100%" height="100%">
          <Defs>
            <LinearGradient id="scrim" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0.45" stopColor={colors.media} stopOpacity={0} />
              <Stop offset="1" stopColor={colors.media} stopOpacity={0.8} />
            </LinearGradient>
          </Defs>
          <Rect width="100%" height="100%" fill="url(#scrim)" />
        </Svg>
      </View>
      <View pointerEvents="none" style={{ gap: 2 }}>{children}</View>
    </View>
  );
}
