/** Where "‹ Perfil" on Kizuna Plus lands when there is nothing behind it. */
export const PREMIUM_RETURN_PATH = "/perfil/ajustes";

type BackRouter = { canGoBack(): boolean; back(): void; replace(href: never): void };

/** Leave Kizuna Plus: back, or to Ajustes when a push or a link opened it first. */
export function leavePremium(router: BackRouter): void {
  if (router.canGoBack()) {
    router.back();
    return;
  }
  router.replace(PREMIUM_RETURN_PATH as never);
}
