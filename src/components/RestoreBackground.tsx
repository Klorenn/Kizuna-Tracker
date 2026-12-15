"use client";

import { useEffect } from "react";
import { setBackground } from "@/app/theme-actions";
import {
  applyBackgroundPhoto,
  readBackgroundPhoto,
} from "@/components/BackgroundPhoto";
import {
  parseBackground,
  readRememberedBackground,
  rememberBackground,
  type Background,
} from "@/lib/background";

/**
 * After a native logout the WebView cookie jar is emptied (incognito wipe), so `bg` falls back to
 * liso even though the person never changed it. localStorage survives that wipe: if this device
 * remembers a background and the cookie does not match, re-paint and rewrite the cookie.
 *
 * Own photo (`foto`): the JPEG stays in localStorage too; we only need the `bg` cookie (or
 * data-bg) to say "foto" again so BackgroundPhoto / CSS run. No account sync.
 */
export function RestoreBackground() {
  useEffect(() => {
    const current = parseBackground(document.documentElement.dataset.bg);
    const stored = readRememberedBackground();
    if (!stored) {
      // seed the mirror while the cookie is still right (first visit after this code ships)
      if (current !== "liso") rememberBackground(current);
      return;
    }
    if (stored === current) return;
    applyRemembered(stored);
    void setBackground(stored);
  }, []);
  return null;
}

function applyRemembered(bg: Background) {
  document.documentElement.dataset.bg = bg;
  rememberBackground(bg);
  if (bg === "foto") applyBackgroundPhoto(readBackgroundPhoto());
  else applyBackgroundPhoto(null);
}
