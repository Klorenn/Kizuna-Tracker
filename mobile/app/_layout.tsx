import Constants from "expo-constants";
import { useFonts } from "expo-font";
import { Slot } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { Linking, Platform } from "react-native";
import { SafeTop } from "../src/components/SafeTop";
import { SessionProvider } from "../src/auth/session";
import { WebSessionWiper } from "../src/web/cookie-wiper";
import { FONT_ASSETS } from "../src/theme/fonts";
import { ThemeProvider } from "../src/theme/ThemeProvider";
import { fetchMinAndroidVersion } from "../src/update/app-version";
import { UpdateGate } from "../src/update/UpdateGate";
import { supabase } from "../src/lib/supabase";

// Stable references so the launch check runs once. A failed read resolves null (fail open).
const readMin = () => fetchMinAndroidVersion(supabase());
const openUrl = (url: string) => void Linking.openURL(url).catch(() => undefined);

export default function RootLayout() {
  // local files: a few ms. On an error the app still opens, with the system font.
  const [fontsLoaded, fontError] = useFonts(FONT_ASSETS);
  if (!fontsLoaded && !fontError) return null;
  return (
    <ThemeProvider>
      <SessionProvider>
        <StatusBar style="auto" />
        <SafeTop>
          <UpdateGate platform={Platform.OS} installed={Constants.expoConfig?.version} readMin={readMin} openUrl={openUrl}>
            <Slot />
          </UpdateGate>
        </SafeTop>
        <WebSessionWiper />
      </SessionProvider>
    </ThemeProvider>
  );
}
