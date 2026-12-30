import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { go } from "../nav/open-path";
import { pokeHoySync } from "../hoy/poke";
import { useToast } from "../ui/Toast";
import { ActionError, ActionRedirect } from "./actions";

type Done<T> = { success?: (value: T) => void; toast?: string; refresh?: boolean };
type Refused = { ok: false; error: string };
const refused = (v: unknown): v is Refused =>
  typeof v === "object" && v !== null && (v as Refused).ok === false && typeof (v as Refused).error === "string";

/**
 * Runs a write from a screen: `const save = useAction(); save.run(() => actions.metas.archiveGoal(id), { success })`.
 * One at a time (a second tap is ignored), the message of a refused write in `error`, saved screens read again after it.
 * `success` gets the action's value, narrowed to its `ok: true` shape.
 */
export function useAction() {
  const client = useQueryClient();
  const router = useRouter();
  const toast = useToast();
  const busy = useRef(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = useCallback(
    async <T>(call: () => Promise<T>, done: Done<Exclude<T, Refused>> = {}): Promise<boolean> => {
      if (busy.current) return false;
      busy.current = true;
      setPending(true);
      setError(null);
      try {
        const value = await call();
        if (refused(value)) {
          setError(value.error);
          return false;
        }
        if (done.refresh !== false) {
          void client.invalidateQueries();
          pokeHoySync(); // Hoy keeps its own copy
        }
        if (done.toast) toast(done.toast);
        done.success?.(value as Exclude<T, Refused>);
        return true;
      } catch (e) {
        if (e instanceof ActionRedirect) {
          void client.invalidateQueries();
          go(router, e.path, "replace");
          return true;
        }
        setError(e instanceof ActionError ? e.message : "No pudimos conectar. Inténtalo de nuevo en unos minutos.");
        return false;
      } finally {
        busy.current = false;
        setPending(false);
      }
    },
    [client, router, toast],
  );
  return { run, pending, error, setError };
}
