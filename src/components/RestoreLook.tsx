"use client";

import { useEffect, useRef } from "react";
import {
  setBackground,
  setBackgroundStrength,
  setColor,
  setCustomColor,
  setSurface,
  setTheme,
} from "@/app/theme-actions";
import {
  applyBackgroundPhoto,
  readBackgroundPhoto,
} from "@/components/BackgroundPhoto";
import { readRememberedBackground } from "@/lib/background";
import {
  applyLookToDocument,
  flushLookToServer,
  isLookDirty,
  readLookPrefs,
  seedLookFromDocument,
  writeLookPrefs,
  type LookPrefsFields,
} from "@/lib/look-prefs";
import { isOffline } from "@/lib/offline-queue";

const syncActions = {
  setTheme,
  setColor,
  setCustomColor,
  setBackground,
  setBackgroundStrength,
  setSurface,
};

/**
 * Restores look prefs from this device after a cookie wipe or offline change, then
 * rewrites cookies when online. Look is per device (like the background photo): logout
 * does not clear localStorage.
 */
export function RestoreLook() {
  const busy = useRef(false);

  useEffect(() => {
    async function restoreAndSync() {
      if (busy.current) return;
      busy.current = true;
      try {
        const stored = readLookPrefs();
        const fromBgKey = readRememberedBackground();
        const seed = seedLookFromDocument();

        if (!stored && !fromBgKey) {
          // first visit after this code ships: mirror what SSR painted
          writeLookPrefs(seed, { dirty: false });
          return;
        }

        const prefs: LookPrefsFields = {
          theme: stored?.theme ?? seed.theme,
          color: stored?.color ?? seed.color,
          customHex: stored?.customHex,
          background: stored?.background ?? fromBgKey ?? seed.background,
          strength: stored?.strength ?? seed.strength,
          surface: stored?.surface ?? seed.surface,
          savedColors: stored?.savedColors,
        };

        const root = document.documentElement;
        const before = {
          theme: root.dataset.theme,
          bg: root.dataset.bg,
          color: root.dataset.color,
        };

        applyLookToDocument(prefs);
        if (prefs.background === "foto") applyBackgroundPhoto(readBackgroundPhoto());
        else if (prefs.background != null) applyBackgroundPhoto(null);

        // keep the mirror complete even when we only had kizuna:bg
        writeLookPrefs(prefs, { dirty: stored?.dirty === true });

        const mismatched =
          (prefs.theme != null && before.theme !== prefs.theme) ||
          (prefs.background != null && before.bg !== prefs.background) ||
          (prefs.customHex != null && before.color !== "custom") ||
          (prefs.customHex == null && prefs.color != null && before.color !== prefs.color);

        if (!isOffline() && (isLookDirty() || mismatched)) {
          await flushLookToServer(syncActions, { ...prefs, dirty: true });
        }
      } finally {
        busy.current = false;
      }
    }

    async function onOnline() {
      if (!isLookDirty()) return;
      await flushLookToServer(syncActions);
    }

    void restoreAndSync();
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
  }, []);

  return null;
}

/** @deprecated Use RestoreLook — kept so older imports keep working until the next cleanup. */
export const RestoreBackground = RestoreLook;
