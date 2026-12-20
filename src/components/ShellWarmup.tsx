"use client";

import { useEffect } from "react";

/** The five bottom tabs. Warming them while online leaves a document copy for the next offline open. */
export const SHELL_TAB_PATHS = ["/", "/amigos", "/retos", "/resumen", "/perfil"] as const;

/**
 * Asks the service worker for each tab document while the phone is online. The worker keeps the
 * HTML (NetworkFirst); a later offline tap can open Perfil, Retos and Resumen even if that tab
 * was not the last screen visited.
 */
export function ShellWarmup() {
  useEffect(() => {
    if (typeof navigator === "undefined" || navigator.onLine === false) return;
    if (!("serviceWorker" in navigator)) return;
    let cancelled = false;
    const warm = () => {
      if (cancelled || navigator.onLine === false) return;
      for (const path of SHELL_TAB_PATHS) {
        void fetch(path, {
          credentials: "include",
          headers: { Accept: "text/html" },
        }).catch(() => undefined);
      }
    };
    const onReady = () => {
      // ready can resolve before this page is controlled; an uncontrolled fetch never lands in kizuna-shell
      if (navigator.serviceWorker.controller) warm();
    };
    // Let the first tab paint and the bottom-nav prefetch finish before pulling five full documents.
    const later = () => {
      timers.push(window.setTimeout(onReady, 1800));
    };
    const timers: number[] = [];
    later();
    navigator.serviceWorker.addEventListener("controllerchange", later);
    void navigator.serviceWorker.ready.then(later);
    window.addEventListener("online", later);
    return () => {
      cancelled = true;
      for (const timer of timers) window.clearTimeout(timer);
      navigator.serviceWorker.removeEventListener("controllerchange", later);
      window.removeEventListener("online", later);
    };
  }, []);
  return null;
}
