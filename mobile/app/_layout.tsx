import { PersistQueryClientProvider } from "@tanstack/react-query-persist-client";
import Constants from "expo-constants";
import { useFonts } from "expo-font";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import * as SystemUI from "expo-system-ui";
import { useEffect } from "react";
import { Linking, Platform } from "react-native";
import { SafeTop } from "../src/components/SafeTop";
import { ReturnPath } from "../src/auth/pending";
import { SessionProvider } from "../src/auth/session";
import { persist, queryClient } from "../src/data/wiring";
import { Backdrop } from "../src/look/Backdrop";
import { FONT_ASSETS } from "../src/theme/fonts";
import { ThemeProvider, useTheme } from "../src/theme/ThemeProvider";
import { PhotoZoomProvider } from "../src/ui/Photo";
import { ToastProvider } from "../src/ui/Toast";
import { fetchMinAndroidVersion } from "../src/update/app-version";
import { UpdateGate } from "../src/update/UpdateGate";
import { supabase } from "../src/lib/supabase";

// Stable references so the launch check runs once. A failed read resolves null (fail open).
const readMin = () => fetchMinAndroidVersion(supabase());
const openUrl = (url: string) => void Linking.openURL(url).catch(() => undefined);

/** The chosen theme, which may not be the phone's, on the status bar and on the window behind the app. */
function SystemBars() {
  const { isDark, colors } = useTheme();
  useEffect(() => void SystemUI.setBackgroundColorAsync(colors.bg).catch(() => undefined), [colors.bg]);
  return <StatusBar style={isDark ? "light" : "dark"} />;
}

/** A stack, not a slot: the legal pages open over either side, and back returns to it as it was. */
function Screens() {
  const { colors } = useTheme();
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }} />;
}

export default function RootLayout() {
  // local files: a few ms. On an error the app still opens, with the system font.
  const [fontsLoaded, fontError] = useFonts(FONT_ASSETS);
  if (!fontsLoaded && !fontError) return null;
  return (
    <ThemeProvider>
      <SessionProvider>
        <SystemBars />
        <ReturnPath />
        <SafeTop>
          <Backdrop />
          <UpdateGate platform={Platform.OS} installed={Constants.expoConfig?.version} readMin={readMin} openUrl={openUrl}>
            {/* the saved screens: each one opens with its last copy and reads again behind it */}
            <PersistQueryClientProvider client={queryClient} persistOptions={persist}>
              <ToastProvider>
                <PhotoZoomProvider>
                  <Screens />
                </PhotoZoomProvider>
              </ToastProvider>
            </PersistQueryClientProvider>
          </UpdateGate>
        </SafeTop>
      </SessionProvider>
    </ThemeProvider>
  );
}
