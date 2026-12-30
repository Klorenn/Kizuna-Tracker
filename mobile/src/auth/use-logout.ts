import * as Notifications from "expo-notifications";
import { useRouter } from "expo-router";
import { useMemo } from "react";
import { unregisterBackgroundSync } from "../background/task";
import { clearSavedScreens } from "../data/wiring";
import { clearHoy } from "../hoy/store";
import { authStorage } from "../lib/auth-storage";
import { supabase } from "../lib/supabase";
import { clearSettings } from "../offline/settings";
import { clearPomodoro } from "../pomodoro/wiring";
import { pushRegistrar } from "../push/wiring";
import { clearWorkoutDrafts } from "../workout/draft";
import { createLogout, signOutEverywhere } from "./logout";

/**
 * Logout of the whole app: push token, scheduled notifications, session (global: also the account's other devices; local fallback when offline), query cache and its MMKV copy,
 * the encrypted auth store, then the welcome screen, as on the web.
 */
export function useLogout() {
  const router = useRouter();
  return useMemo(
    () =>
      createLogout({
        stopBackground: unregisterBackgroundSync,
        unregisterPush: () => pushRegistrar.unregister(),
        cancelScheduled: () => Notifications.cancelAllScheduledNotificationsAsync(),
        signOut: () => signOutEverywhere(supabase().auth),
        clearPersisted: () => {
          clearSavedScreens();
          clearHoy();
          clearSettings();
          clearPomodoro();
          clearWorkoutDrafts();
        },
        clearAuthStore: () => authStorage.clear(),
        goToLogin: () => router.replace("/bienvenida"),
      }),
    [router],
  );
}
