const { withAndroidManifest } = require("expo/config-plugins");

const isLink = (filter) => (filter.action ?? []).some((a) => a.$["android:name"] === "android.intent.action.VIEW");

/**
 * expo-alternate-app-icons copies the main activity's link filter to every icon alias, so a kizuna://app link matches two
 * entries of the same app and Android asks which one to use. The aliases only need to be launcher icons.
 */
module.exports = (config) =>
  withAndroidManifest(config, (c) => {
    for (const app of c.modResults.manifest.application ?? [])
      for (const alias of app["activity-alias"] ?? []) alias["intent-filter"] = (alias["intent-filter"] ?? []).filter((f) => !isLink(f));
    return c;
  });
