import { useState } from "react";
import { Image, Pressable, StyleSheet, Text, View, type ImageSourcePropType } from "react-native";
import { getAppIconName, setAlternateAppIcon, supportsAlternateIcons } from "expo-alternate-app-icons";
import { APP_ICONS, currentAppIcon, type AppIcon } from "../lib/app-icons";
import { useTheme } from "../theme/ThemeProvider";

// static requires: Metro bundles each preview
const PREVIEW: Record<string, ImageSourcePropType> = {
  indigo: require("../../assets/app-icons/indigo-preview.png"),
  sumi: require("../../assets/app-icons/sumi-preview.png"),
  washi: require("../../assets/app-icons/washi-preview.png"),
  shu: require("../../assets/app-icons/shu-preview.png"),
  matcha: require("../../assets/app-icons/matcha-preview.png"),
  sakura: require("../../assets/app-icons/sakura-preview.png"),
  yoru: require("../../assets/app-icons/yoru-preview.png"),
  asahi: require("../../assets/app-icons/asahi-preview.png"),
};

function readCurrent(): AppIcon {
  try {
    return currentAppIcon(getAppIconName());
  } catch {
    return APP_ICONS[0];
  }
}

/**
 * Kizuna Plus: choose the icon the app shows on the home screen. Rendered only for Plus accounts
 * (the Plus screen decides); nothing on a device that cannot change icons.
 */
export function AppIconPicker() {
  const { colors, radius } = useTheme();
  const [current, setCurrent] = useState<AppIcon>(readCurrent);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!supportsAlternateIcons) return null;

  async function choose(icon: AppIcon) {
    if (busy || icon.key === current.key) return;
    setBusy(true);
    setError(null);
    try {
      await setAlternateAppIcon(icon.name);
      setCurrent(icon);
    } catch {
      setError("No pudimos cambiar el ícono. Inténtalo de nuevo.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={[styles.box, { borderColor: colors.line, borderRadius: radius.md, backgroundColor: colors.surface }]}>
      <Text style={{ color: colors.text, fontWeight: "600" }}>Ícono de la app</Text>
      <Text style={{ color: colors.muted, fontSize: 13, lineHeight: 19 }}>Elige cómo se ve Kizuna en tu pantalla de inicio. Puede tardar unos segundos en cambiar.</Text>
      <View accessibilityRole="radiogroup" style={styles.grid}>
        {APP_ICONS.map((icon) => {
          const selected = icon.key === current.key;
          return (
            <Pressable
              key={icon.key}
              accessibilityRole="radio"
              accessibilityState={{ selected, disabled: busy }}
              accessibilityLabel={`Ícono ${icon.label}`}
              disabled={busy}
              onPress={() => void choose(icon)}
              style={styles.tile}
            >
              <Image source={PREVIEW[icon.key]} style={[styles.image, { borderColor: selected ? colors.accent : colors.line, borderWidth: selected ? 3 : 1 }]} />
              <Text style={{ color: selected ? colors.text : colors.muted, fontSize: 12, fontWeight: selected ? "700" : "400" }}>{icon.label}</Text>
            </Pressable>
          );
        })}
      </View>
      {error ? <Text accessibilityRole="alert" style={{ color: colors.muted, fontSize: 13 }}>{error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { borderWidth: 1, padding: 16, gap: 10 },
  grid: { flexDirection: "row", flexWrap: "wrap", rowGap: 12 },
  tile: { width: "25%", alignItems: "center", gap: 4, minHeight: 44 },
  image: { width: 56, height: 56, borderRadius: 14 },
});
