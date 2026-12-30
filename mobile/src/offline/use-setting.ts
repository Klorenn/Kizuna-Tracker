import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useRef, useState } from "react";
import { useSession } from "../auth/session";
import { useToast } from "../ui/Toast";
import { submitSetting, type SettingChange } from "./settings";

/** `useAction` for what Ajustes and Cuerpo save: without network the change stays on the phone and is sent later. */
export function useSetting() {
  const client = useQueryClient();
  const userId = useSession().session?.user.id ?? "";
  const toast = useToast();
  const busy = useRef(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = useCallback(
    async (change: SettingChange, done: { success?: () => void; toast?: string } = {}): Promise<boolean> => {
      if (busy.current) return false;
      busy.current = true;
      setPending(true);
      setError(null);
      try {
        const result = await submitSetting(client, userId, change);
        // sent or refused, the screens read what the server has now
        if (!result.ok || !result.queued) void client.invalidateQueries();
        if (!result.ok) {
          setError(result.error);
          return false;
        }
        if (result.queued) toast("Guardado en el teléfono. Se envía cuando haya conexión.");
        else if (done.toast) toast(done.toast);
        done.success?.();
        return true;
      } finally {
        busy.current = false;
        setPending(false);
      }
    },
    [client, userId, toast],
  );
  return { run, pending, error, setError };
}
