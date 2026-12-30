/** The group detail's pure helpers (`group-view`, shared with the native app) plus the web's single-flight action runner. */
import { CONNECTION_ERROR, safeAction } from "@/lib/safe-action";
import type { GroupResult } from "@/lib/groups-contract";

export * from "./group-view";

/**
 * Single-flight runner: a second call while one is running is ignored (`null`), so a double tap
 * cannot submit twice even before React re-renders the disabled button. A thrown action (network)
 * becomes an error result; Next's control-flow errors are rethrown by `safeAction`.
 */
export function createRunner() {
  let busy = false;
  return {
    busy: () => busy,
    async run<T>(fn: () => Promise<GroupResult<T>>): Promise<GroupResult<T> | null> {
      if (busy) return null;
      busy = true;
      try {
        const r = await safeAction(fn);
        return r.ok ? r.value : { ok: false, error: r.error || CONNECTION_ERROR };
      } finally {
        busy = false;
      }
    },
  };
}
