import { useState } from "react";
import { Linking } from "react-native";
import { PushBanner } from "./PushBanner";
import { usePushPermission } from "./use-push-permission";
import { pushRegistrar } from "./wiring";

/**
 * The permission banner over the WebView, dismissible for the session: "Activar" while the system can still ask, "Abrir ajustes"
 * after a denial (native push is the only push in the app and the web hides its own settings row inside it).
 */
export function PushPrompt() {
  const { state, enable, openSettings } = usePushPermission(pushRegistrar, { openSettings: () => void Linking.openSettings() });
  const [dismissed, setDismissed] = useState(false);
  // ask: the in-context prompt; blocked: the system settings are the only way back (web Ajustes hides push in the app)
  if (dismissed || (state !== "ask" && state !== "blocked")) return null;
  return <PushBanner state={state} onEnable={() => void enable()} onOpenSettings={openSettings} onDismiss={() => setDismissed(true)} />;
}
