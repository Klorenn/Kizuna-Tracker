import list from "../../app-icons.json";

/**
 * Home-screen icon variants (Kizuna Plus): the 絆 mark on eight backgrounds. `name` is the icon's
 * name in the native project (expo-alternate-app-icons, PascalCase); null is the app's own icon.
 * The list is app-icons.json at the project root, because app.config.ts reads it too (the config
 * loader cannot import TypeScript from src); the images live in assets/app-icons.
 */
export type AppIcon = { key: string; name: string | null; label: string };

export const APP_ICONS: readonly AppIcon[] = list;

/** Which entry is in use, from the native icon name (null or unknown: the app's own icon). */
export function currentAppIcon(nativeName: string | null | undefined): AppIcon {
  return APP_ICONS.find((i) => i.name !== null && i.name === nativeName) ?? APP_ICONS[0];
}
