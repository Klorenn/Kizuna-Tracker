import { useSyncExternalStore } from "react";
import { createMMKV } from "react-native-mmkv";
import { DEFAULT_BACKGROUND_LEVEL, type Background, type BackgroundLevel, type SurfaceLevel } from "@/lib/background";
import { parseLookPrefs } from "@/lib/look-fields";
import type { Color, Theme } from "@/lib/theme";

/** How the app looks on this phone (theme, colour, background). Read at once at launch, so nothing flashes; a logout keeps it, as on the web. */
export type Look = {
  theme: Theme;
  color: Color;
  /** the custom accent in use, or null while a named colour is */
  customHex: string | null;
  savedColors: string[];
  background: Background;
  strength: BackgroundLevel;
  surface: SurfaceLevel;
  /** file name of the own photo inside the app's documents, or null */
  photo: string | null;
};

export const DEFAULT_LOOK: Look = { theme: "system", color: "indigo", customHex: null, savedColors: [], background: "liso", strength: DEFAULT_BACKGROUND_LEVEL, surface: 0, photo: null };

const KEY = "kizuna:look";
const PHOTO_KEY = "kizuna:bg-photo";
const kv = createMMKV({ id: "look" });

function read(): Look {
  const { dirty: _, ...stored } = parseLookPrefs(kv.getString(KEY)) ?? { dirty: false };
  return { ...DEFAULT_LOOK, ...stored, photo: kv.getString(PHOTO_KEY) ?? null };
}

let current = read();
const listeners = new Set<() => void>();

export const getLook = (): Look => current;
export function setLook(patch: Partial<Look>): void {
  current = { ...current, ...patch };
  const { photo, ...prefs } = current;
  kv.set(KEY, JSON.stringify(prefs));
  if (photo) kv.set(PHOTO_KEY, photo);
  else kv.remove(PHOTO_KEY);
  listeners.forEach((l) => l());
}
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};
export const useLook = (): Look => useSyncExternalStore(subscribe, getLook);
