import { useEffect, useState, type ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { FONT } from "../theme/fonts";
import { useTheme } from "../theme/ThemeProvider";
import { needsUpdate } from "./app-version";

export const PLAY_STORE_URL = "https://play.google.com/store/apps/details?id=com.kizunatracker.app";

type Props = {
  platform: string;
  /** Installed version (Constants.expoConfig.version: the runtime version under the appVersion policy). */
  installed: string | null | undefined;
  readMin: () => Promise<string | null>;
  openUrl: (url: string) => void;
  children: ReactNode;
};

/**
 * Checks once on launch whether this Android build is below the owner's minimum. The app shows while checking and
 * whenever the answer is unknown (read failed, no minimum): only a confirmed "too old" blocks.
 */
export function UpdateGate({ platform, installed, readMin, openUrl, children }: Props) {
  const [blocked, setBlocked] = useState(false);

  useEffect(() => {
    if (platform !== "android") return;
    let alive = true;
    readMin()
      .then((min) => {
        if (alive && needsUpdate(installed, min)) setBlocked(true);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [platform, installed, readMin]);

  if (!blocked) return <>{children}</>;
  return <UpdateScreen onUpdate={() => openUrl(PLAY_STORE_URL)} />;
}

export function UpdateScreen({ onUpdate }: { onUpdate: () => void }) {
  const { colors, radius } = useTheme();
  return (
    <View style={[styles.screen, { backgroundColor: colors.paper }]}>
      <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>
        Actualiza Kizuna
      </Text>
      <Text style={[styles.body, { color: colors.muted }]}>
        Esta versión de la app ya no es compatible. Instala la última desde Google Play para seguir usando Kizuna.
      </Text>
      <Pressable
        accessibilityRole="button"
        onPress={onUpdate}
        style={[styles.button, { backgroundColor: colors.accent, borderRadius: radius.md }]}
      >
        <Text style={[styles.buttonText, { color: colors.onAccent }]}>Actualizar en Google Play</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24, gap: 12 },
  title: { fontSize: 24, fontFamily: FONT.semibold, textAlign: "center" },
  body: { fontSize: 15, fontFamily: FONT.regular, textAlign: "center", maxWidth: 320, lineHeight: 21 },
  button: { marginTop: 12, minHeight: 48, paddingHorizontal: 20, justifyContent: "center" },
  buttonText: { fontSize: 16, fontFamily: FONT.medium },
});
