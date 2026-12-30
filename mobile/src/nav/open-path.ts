import { useRouter } from "expo-router";
import { useCallback } from "react";
import { TAB_ROUTES, routeFor } from "./routes";

const isTab = (href: string) => TAB_ROUTES.some((t) => t.href === href.split(/[?#]/)[0]);

/** Opens a web path. The tabs are always under the other screens, so a tab goes back to them: pushing would stack a second set. */
export function go(router: Pick<ReturnType<typeof useRouter>, "push" | "replace" | "dismissTo">, path: string, how: "push" | "replace" = "push"): void {
  const href = routeFor(path);
  if (!href) return;
  if (isTab(href)) router.dismissTo(href as never);
  else router[how](href as never);
}

/** `const open = useOpen(); open("/retos/123")`: opens a web path as its app screen. The only way screens navigate. */
export function useOpen(): (path: string, how?: "push" | "replace") => void {
  const router = useRouter();
  return useCallback((path, how) => go(router, path, how), [router]);
}
