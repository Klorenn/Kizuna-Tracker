import { useRouter } from "expo-router";
import { useCallback } from "react";
import { routeFor } from "../nav/routes";

/** Goes back down the stack to a screen already under this one (or replaces this one with it): after a save or a delete. */
export function useReturnTo(): (path: string) => void {
  const router = useRouter();
  return useCallback(
    (path) => {
      const href = routeFor(path);
      if (href) router.dismissTo(href as never);
    },
    [router],
  );
}
