import { Redirect, Stack } from "expo-router";
import { useEffect } from "react";
import { View } from "react-native";
import { gateTarget } from "../../src/auth/gate";
import { useSession } from "../../src/auth/session";
import { registerBackgroundSync } from "../../src/background/task";
import { HoySync } from "../../src/hoy/sync";
import { AppNotices } from "../../src/shell/AppNotices";
import { useFreshOnFocus } from "../../src/data/fresh-on-focus";
import { PushBridge } from "../../src/push/PushBridge";
import { useTheme } from "../../src/theme/ThemeProvider";
import { PushPrompt } from "../../src/push/PushPrompt";

/** The auth gate: nothing under (app) renders without a session. */
export default function AppLayout() {
  const { colors } = useTheme();
  const { state } = useSession();
  const screenListeners = useFreshOnFocus();
  useEffect(() => {
    if (state.status === "signedIn") void registerBackgroundSync();
  }, [state.status]);
  const target = gateTarget(state, "app");
  if (target === "wait") return null;
  if (target === "/bienvenida") return <Redirect href="/bienvenida" />;
  return (
    // flex: 1 down the whole chain so the screens get all the room; the banner is in-flow above it, never an overlay
    <View testID="app-frame" style={{ flex: 1 }}>
      <PushBridge />
      <HoySync />
      <PushPrompt />
      <AppNotices>
        <Stack screenListeners={screenListeners} screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }} />
      </AppNotices>
    </View>
  );
}
