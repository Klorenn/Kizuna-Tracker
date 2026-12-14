"use client";

import { useEffect } from "react";
import {
  BACKGROUND_PHOTO_FRAME_KEY,
  BACKGROUND_PHOTO_KEY,
  isPhotoDataUrl,
  parsePhotoFrame,
  photoCssValue,
  type PhotoFrame,
} from "@/lib/background";

/** Frames the own-photo background on this page: where its focus sits and how far it is zoomed in. */
export function applyPhotoFrame(frame: PhotoFrame) {
  const root = document.documentElement;
  root.style.setProperty("--bg-photo-position", `${frame.x}% ${frame.y}%`);
  root.style.setProperty("--bg-photo-zoom", String(frame.zoom));
}

/** Paints (or, with null, removes) the own-photo background on this page. */
export function applyBackgroundPhoto(dataUrl: string | null, frame: PhotoFrame = readPhotoFrame()) {
  const root = document.documentElement;
  if (dataUrl) root.style.setProperty("--bg-photo", photoCssValue(dataUrl));
  else root.style.removeProperty("--bg-photo");
  applyPhotoFrame(frame);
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

/** How the photo is framed on this device (the default frame when nothing usable is stored). */
export function readPhotoFrame(): PhotoFrame {
  try {
    return parsePhotoFrame(window.localStorage.getItem(BACKGROUND_PHOTO_FRAME_KEY));
  } catch {
    return parsePhotoFrame(null);
  }
}

export function savePhotoFrame(frame: PhotoFrame) {
  try {
    window.localStorage.setItem(BACKGROUND_PHOTO_FRAME_KEY, JSON.stringify(frame));
  } catch {
    // storage full or blocked: the frame still applies to this page
  }
}

/**
 * Mounted by the root layout while the background is "foto": reads the photo and its frame from this
 * device and hands them to the CSS. Without a photo (another device, cleared storage) the page keeps
 * the plain paper.
 */
export function BackgroundPhoto() {
  useEffect(() => {
    applyBackgroundPhoto(readBackgroundPhoto());
  }, []);
  return null;
}
