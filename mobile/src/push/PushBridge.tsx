import { useEffect } from "react";
import { AppState } from "react-native";
import { usePushLinks, type LinksApi } from "./use-push-links";
import { pushRegistrar } from "./wiring";

type Props = { registrar?: Pick<typeof pushRegistrar, "sync" | "watchRotation">; linksApi?: LinksApi };

/**
 * Mounted once the session gate has passed: registers this device for push when the permission is granted (on open and on
 * every return to the foreground; it never prompts: PushPrompt does), keeps the token fresh, and routes taps on a push.
 */
export function PushBridge({ registrar = pushRegistrar, linksApi }: Props) {
  usePushLinks(linksApi);
  useEffect(() => {
    void registrar.sync();
    // back from the system settings (or the prompt) with the permission granted: register without waiting for a cold start
    const sub = AppState.addEventListener("change", (s) => s === "active" && void registrar.sync());
    const stop = registrar.watchRotation();
    return () => {
      sub.remove();
      stop();
    };
  }, [registrar]);
  return null;
}
