import { mapWebPath } from "../push/map-web-path";

/** Where "‹ Perfil" on Kizuna Plus lands: the web settings row that opened it. */
export const PREMIUM_RETURN_PATH = "/perfil/ajustes";

type BackRouter = { canGoBack(): boolean; back(): void; replace(href: never): void };

/**
 * Leave the native Plus screen. The web opens it with `router.replace("/premium")`, so under the root Slot there is
 * usually no history to go back to: then reopen the web on the settings page instead of doing nothing.
 */
export function leavePremium(router: BackRouter, nonce: number = Date.now()): void {
  if (router.canGoBack()) {
    router.back();
    return;
  }
  router.replace((mapWebPath(PREMIUM_RETURN_PATH, nonce) ?? "/") as never);
}
