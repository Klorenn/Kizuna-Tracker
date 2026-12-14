"use client";

import { useEffect } from "react";
import { BACKGROUND_PHOTO_KEY, isPhotoDataUrl, photoCssValue } from "@/lib/background";

/** Paints (or, with null, removes) the own-photo background on this page. */
export function applyBackgroundPhoto(dataUrl: string | null) {
  const root = document.documentElement;
  if (dataUrl) root.style.setProperty("--bg-photo", photoCssValue(dataUrl));
  else root.style.removeProperty("--bg-photo");
}

/** The photo kept on this device, or null (none, unreadable storage, or not an image). */
export function readBackgroundPhoto(): string | null {
  try {
    const v = window.localStorage.getItem(BACKGROUND_PHOTO_KEY);
    return isPhotoDataUrl(v) ? v : null;
  } catch {
    return null;
  }
}

/**
 * Mounted by the root layout while the background is "foto": reads the photo from this device and
 * hands it to the CSS. Without one (another device, cleared storage) the page keeps the plain paper.
 */
export function BackgroundPhoto() {
  useEffect(() => {
    applyBackgroundPhoto(readBackgroundPhoto());
  }, []);
  return null;
}
