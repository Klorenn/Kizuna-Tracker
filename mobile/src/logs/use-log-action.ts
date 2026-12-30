import { useQueryClient } from "@tanstack/react-query";
import { useAction } from "../api/use-action";
import { pokeHoySync } from "../hoy/poke";

/**
 * `useAction` for the log forms. Hoy keeps its own copy, so it is asked to read again after a write, also when the habit
 * was marked but its log was refused (`checkedIn`).
 */
export function useLogAction() {
  const client = useQueryClient();
  const action = useAction();
  const run: typeof action.run = (call, done) =>
    action.run(async () => {
      const value = await call();
      const v = value as { ok?: boolean; checkedIn?: boolean } | null | undefined;
      if (v?.ok) pokeHoySync();
      else if (v?.checkedIn) {
        void client.invalidateQueries();
        pokeHoySync();
      }
      return value;
    }, done);
  return { ...action, run };
}
