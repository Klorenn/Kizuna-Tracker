import { useCallback, useEffect, useState } from "react";
import { AppState } from "react-native";
import type { PermissionState } from "./registrar";

export type PushPermissionView = PermissionState | "unknown";
type Registrar = { permission(): Promise<PermissionState>; enable(): Promise<PermissionState>; askOnce?(): Promise<PermissionState> };

/** The notification permission for the Hoy banner. Refreshes when the app returns from the system settings. */
export function usePushPermission(registrar: Registrar, system: { openSettings: () => void }) {
  const [state, setState] = useState<PushPermissionView>("unknown");

  const refresh = useCallback(() => {
    registrar.permission().then(setState, () => undefined);
  }, [registrar]);

  useEffect(() => {
    // first mount after login: the system prompt once (askOnce), otherwise just read the state
    (registrar.askOnce ? registrar.askOnce() : registrar.permission()).then(setState, () => undefined);
    const sub = AppState.addEventListener("change", (s) => s === "active" && refresh());
    return () => sub.remove();
  }, [refresh, registrar]);

  const enable = useCallback(async () => {
    setState(await registrar.enable());
  }, [registrar]);

  return { state, enable, openSettings: system.openSettings };
}
