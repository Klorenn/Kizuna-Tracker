import config, { assertEasBuildEnv, PRODUCTION_SUPABASE_REF } from "../app.config";

const expo = config({ config: {} } as never);

const goodEasEnv = {
  EAS_BUILD: "true",
  EXPO_PUBLIC_SUPABASE_URL: `https://${PRODUCTION_SUPABASE_REF}.supabase.co`,
  EXPO_PUBLIC_SUPABASE_ANON_KEY: "anon",
  EXPO_PUBLIC_API_URL: "https://kizuna-tracker.vercel.app",
  GOOGLE_SERVICES_JSON: "./google-services.json",
};

describe("app.config", () => {
  it("keeps the TWA identity so the APK installs as an update over it", () => {
    expect(expo.android?.package).toBe("com.kizunatracker.app");
    // 1.1.0 / versionCode 4 is already published; Play releases must increase the version code.
    // native-release.sh bumps both, so the floor is the last build uploaded, not the current one
    expect(expo.android?.versionCode).toBeGreaterThanOrEqual(22);
    expect(expo.version).toMatch(/^1\.1\.\d+$/);
  });
  it("fails EAS builds when EXPO_PUBLIC_* or GOOGLE_SERVICES_JSON are missing (1.1.7 crash)", () => {
    expect(() => assertEasBuildEnv({ EAS_BUILD: "true" })).toThrow(/EXPO_PUBLIC_SUPABASE_URL/);
    expect(() => assertEasBuildEnv(goodEasEnv)).not.toThrow();
    expect(() => assertEasBuildEnv({})).not.toThrow();
  });
  it("rejects the 1.1.8 fkps typo host that does not resolve (login setSession fails)", () => {
    expect(PRODUCTION_SUPABASE_REF).toBe("xhjgybtyfkfixkrzlfmx");
    expect(() =>
      assertEasBuildEnv({
        ...goodEasEnv,
        EXPO_PUBLIC_SUPABASE_URL: "https://xhjgybtyfkpskrzlfmx.supabase.co",
      }),
    ).toThrow(/xhjgybtyfkfixkrzlfmx/);
  });
  it("registers the kizuna:// scheme and a VIEW intent filter for it, with no https filter", () => {
    expect(expo.scheme).toBe("kizuna");
    const filters = expo.android?.intentFilters ?? [];
    expect(filters).toHaveLength(1);
    expect(filters[0].action).toBe("VIEW");
    // host "app": the widget's kizuna://widget/pair activity must be the ONLY match for its link (no chooser)
    expect(filters[0].data).toEqual([{ scheme: "kizuna", host: "app" }]);
    expect(JSON.stringify(filters)).not.toContain("https");
    expect(JSON.stringify(filters)).not.toContain("autoVerify");
  });
  it("declares location permissions for the gym check-in", () => {
    expect(expo.android?.permissions).toEqual([
      "android.permission.ACCESS_COARSE_LOCATION",
      "android.permission.ACCESS_FINE_LOCATION",
    ]);
  });
  it("asks for the location in Spanish and only in the foreground, and links the map", () => {
    const entry = (expo.plugins as unknown[]).find((p) => Array.isArray(p) && p[0] === "expo-location") as [string, Record<string, unknown>] | undefined;
    expect(entry?.[1]).toMatchObject({ locationAlwaysPermission: false, locationAlwaysAndWhenInUsePermission: false, isAndroidBackgroundLocationEnabled: false, isIosBackgroundLocationEnabled: false });
    expect(entry?.[1].locationWhenInUsePermission).toMatch(/ubicación/);
    expect(expo.plugins).toContain("@maplibre/maplibre-react-native");
  });
  it("registers the expo-notifications plugin with the monochrome small icon", () => {
    const entry = (expo.plugins as unknown[]).find((p) => Array.isArray(p) && p[0] === "expo-notifications") as [string, Record<string, unknown>] | undefined;
    expect(entry?.[1]).toMatchObject({ icon: "./assets/android-icon-monochrome.png" });
  });
  it("uses the appVersion runtime policy (fingerprint differs between local and EAS) and the router plugin", () => {
    expect(expo.runtimeVersion).toEqual({ policy: "appVersion" });
    expect(expo.plugins).toContain("expo-router");
    expect(expo.plugins).toContain("expo-secure-store");
    expect(expo.plugins).toContain("./plugins/with-kizuna-widget");
    expect(expo.plugins).toContain("./plugins/with-single-link-activity");
    expect(expo.plugins).toContain("./plugins/with-latest-intent");
  });
  it("declares the camera permission for the proof photos, with Spanish copy, and nothing for the gallery", () => {
    const entry = (expo.plugins as unknown[]).find((p) => Array.isArray(p) && p[0] === "expo-image-picker") as [string, Record<string, unknown>] | undefined;
    expect(entry).toBeTruthy();
    expect(entry![1].cameraPermission).toMatch(/cámara/);
    expect(entry![1].photosPermission).toBe(false);
    expect(entry![1].microphonePermission).toBe(false);
  });
  it("ships seven alternate home-screen icons, each with its files on disk", () => {
    const entry = (expo.plugins as unknown[]).find((p) => Array.isArray(p) && p[0] === "expo-alternate-app-icons") as [string, { name: string; ios: string; android: { foregroundImage: string; backgroundImage: string } }[]] | undefined;
    expect(entry?.[1].map((i) => i.name)).toEqual(["Sumi", "Washi", "Shu", "Matcha", "Sakura", "Yoru", "Asahi"]);
    const fs = require("node:fs") as typeof import("node:fs");
    const path = require("node:path") as typeof import("node:path");
    for (const icon of entry![1]) {
      for (const file of [icon.ios, icon.android.foregroundImage, icon.android.backgroundImage]) {
        expect(fs.existsSync(path.resolve(__dirname, "..", file))).toBe(true);
      }
    }
  });
  it("reads secrets from the environment, never from the file", () => {
    const prev = process.env.GOOGLE_SERVICES_JSON;
    process.env.GOOGLE_SERVICES_JSON = "./google-services.json";
    try {
      expect(config({ config: {} } as never).android?.googleServicesFile).toBe("./google-services.json");
    } finally {
      if (prev === undefined) delete process.env.GOOGLE_SERVICES_JSON;
      else process.env.GOOGLE_SERVICES_JSON = prev;
    }
  });
});
