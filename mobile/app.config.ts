import type { ConfigContext, ExpoConfig } from "expo/config";
// plain JSON: the config loader cannot import TypeScript from src (src/lib/app-icons.ts reads the same file)
// eslint-disable-next-line @typescript-eslint/no-require-imports
const APP_ICONS = require("./app-icons.json") as { key: string; name: string | null; label: string }[];

/** One plugin entry per alternate icon; the default one is the app's own. */
const appIconPluginEntries = () =>
  APP_ICONS.filter((i) => i.name !== null).map((i) => ({
    name: i.name as string,
    ios: `./assets/app-icons/${i.key}-ios.png`,
    android: { foregroundImage: `./assets/app-icons/${i.key}-foreground.png`, backgroundImage: `./assets/app-icons/${i.key}-background.png` },
  }));

/**
 * Kizuna native app. The identity (package, versionCode >= 4, release keystore) is the TWA's, so the APK installs as an
 * update over it. versionCode is bumped by hand (eas.json: appVersionSource "local"). Secrets and ids come from the
 * environment (EAS file/env vars), never from this file.
 */
// Public id of @kl0renn/kizuna on EAS (not a secret); EAS_PROJECT_ID env overrides it.
const EAS_PROJECT_ID = "13a6b826-9d28-47f4-a0eb-12d3763fe0b8";

/** Public + FCM file that must be present on EAS; without them the APK opens and dies (env() throw / no Firebase). */
const REQUIRED_EAS_ENV = [
  "EXPO_PUBLIC_SUPABASE_URL",
  "EXPO_PUBLIC_SUPABASE_ANON_KEY",
  "EXPO_PUBLIC_API_URL",
  "GOOGLE_SERVICES_JSON",
] as const;

/**
 * sa-east-1 production project ref (docs/MIGRATION-SA-EAST-1.md, .mcp.json).
 * 1.1.8 shipped a typo (`fkps` instead of `fkfix`) that does not resolve — login API OK, setSession dies.
 */
export const PRODUCTION_SUPABASE_REF = "xhjgybtyfkfixkrzlfmx";

/** Fail the EAS build when production secrets were never copied to this Expo project (1.1.7 crash). */
export function assertEasBuildEnv(env: Readonly<Record<string, string | undefined>> = process.env): void {
  if (env.EAS_BUILD !== "true") return;
  const missing = REQUIRED_EAS_ENV.filter((name) => !(env[name]?.trim() ?? ""));
  if (missing.length) {
    throw new Error(
      `EAS build missing required env (APK would crash on launch): ${missing.join(", ")}. Set them on the Expo project for this environment.`,
    );
  }
  const url = env.EXPO_PUBLIC_SUPABASE_URL?.trim() ?? "";
  if (!url.includes(`${PRODUCTION_SUPABASE_REF}.supabase.co`)) {
    throw new Error(
      `EAS build EXPO_PUBLIC_SUPABASE_URL must be https://${PRODUCTION_SUPABASE_REF}.supabase.co (1.1.8 typo broke login). Got: ${url}`,
    );
  }
}

/**
 * `APP_VARIANT=dev` builds "Kizuna Dev": another package and scheme, so it installs next to the production app.
 * Everything else (updates url, projectId, version) is shared.
 */
const IS_DEV = process.env.APP_VARIANT === "dev";
const SCHEME = IS_DEV ? "kizuna-dev" : "kizuna";

export default ({ config }: ConfigContext): ExpoConfig => {
  assertEasBuildEnv();
  return {
  ...config,
  name: IS_DEV ? "Kizuna Dev" : "Kizuna",
  slug: "kizuna",
  owner: "kl0renn",
  version: "1.1.15",
  scheme: SCHEME,
  orientation: "portrait",
  icon: "./assets/icon.png",
  userInterfaceStyle: "automatic",
  // appVersion, not fingerprint: the fingerprint depends on EAS-only env (google-services) and never matches locally.
  runtimeVersion: { policy: "appVersion" },
  updates: { url: process.env.EAS_UPDATES_URL ?? `https://u.expo.dev/${EAS_PROJECT_ID}` },
  android: {
    package: IS_DEV ? "com.kizunatracker.app.dev" : "com.kizunatracker.app",
    versionCode: 21,
    permissions: ["android.permission.ACCESS_COARSE_LOCATION", "android.permission.ACCESS_FINE_LOCATION"],
    adaptiveIcon: {
      backgroundColor: "#FAFAFA",
      foregroundImage: "./assets/android-icon-foreground.png",
      backgroundImage: "./assets/android-icon-background.png",
      monochromeImage: "./assets/android-icon-monochrome.png",
    },
    googleServicesFile: process.env.GOOGLE_SERVICES_JSON,
    // kizuna://app only. The widget owns kizuna://widget/pair (its own activity): with a bare scheme both would match and Android
    // would show a chooser. No https filter and no autoVerify: https links stay with the TWA/browser during the transition.
    intentFilters: [{ action: "VIEW", category: ["BROWSABLE", "DEFAULT"], data: [{ scheme: SCHEME, host: "app" }] }],
  },
  plugins: [
    // first in the list: manifest changes run last to first, and this one cleans up after the icons plugin
    "./plugins/with-single-link-activity",
    "./plugins/with-latest-intent",
    "expo-router",
    "expo-secure-store",
    // pushes: the small status-bar icon must be monochrome; the channel and the permission are handled in code
    ["expo-notifications", { icon: "./assets/android-icon-monochrome.png", color: "#5a5ac2" }],
    "./plugins/with-kizuna-widget",
    // the camera only (proof photos): no gallery, no microphone
    ["expo-image-picker", { cameraPermission: "Kizuna usa la cámara para tus fotos de prueba.", photosPermission: false, microphonePermission: false }],
    // foreground only, asked when the person taps "Ver si estoy en el gym"
    ["expo-location", {
      locationWhenInUsePermission: "Kizuna usa tu ubicación para confirmar que estás en tu gym.",
      locationAlwaysAndWhenInUsePermission: false,
      locationAlwaysPermission: false,
      locationFullAccuracyPermission: false,
      motionUsagePermission: false,
      isIosBackgroundLocationEnabled: false,
      isAndroidBackgroundLocationEnabled: false,
      isAndroidForegroundServiceEnabled: false,
    }],
    "@maplibre/maplibre-react-native",
    "expo-iap",
    // sends the queue and refreshes Hoy with the app closed (src/background)
    "expo-background-task",
    "expo-sharing",
    // Kizuna Plus: seven alternate home-screen icons next to the default one (src/lib/app-icons.ts)
    ["expo-alternate-app-icons", appIconPluginEntries()],
  ],
  extra: { eas: { projectId: process.env.EAS_PROJECT_ID ?? EAS_PROJECT_ID } },
};
};
