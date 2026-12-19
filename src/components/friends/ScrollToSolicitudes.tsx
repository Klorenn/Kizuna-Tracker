"use client";

import { useEffect } from "react";

/** After a friend-request notification, bring Aceptar / Rechazar onto the screen. */
export function ScrollToSolicitudes() {
  useEffect(() => {
    document.getElementById("solicitudes")?.scrollIntoView({ block: "start" });
  }, []);
  return null;
}
