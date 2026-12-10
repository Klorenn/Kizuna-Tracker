import { useEffect } from "react";
import { AppState } from "react-native";
import { useSession } from "../auth/session";
import { usePushLinks, type LinksApi } from "./use-push-links";
import { pushRegistrar } from "./wiring";

type Props = { registrar?: Pick<typeof pushRegistrar, "sync" | "watchRotation">; linksApi?: LinksApi };

/**
 * Mounted once the session gate has passed: registers this device for push when the permission is granted (on open and on
 * every return to the foreground; it never prompts: PushPrompt does), keeps the token fresh, and routes taps on a push.
 */
export function PushBridge({ registrar = pushRegistrar, linksApi }: Props) {
  usePushLinks(linksApi);
  const userId = useSession().session?.user.id ?? "";
  useEffect(() => {
    // mount, login or another account on this device: always posts, so the row is bound to this user
    void registrar.sync({ userId });
    // back from the system settings with the permission granted: register without waiting for a cold start
    const sub = AppState.addEventListener("change", (s) => s === "active" && void registrar.sync({ userId, foreground: true }));
    const stop = registrar.watchRotation();
    return () => {
      sub.remove();
      stop();
    };
  }, [registrar, userId]);
  return null;
}
