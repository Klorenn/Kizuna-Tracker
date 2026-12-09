import eas from "../eas.json";

describe("EAS distribution profiles", () => {
  it("keeps the GitHub APK release and Google Play AAB release separate", () => {
    expect(eas.build.production.android?.buildType).toBe("apk");
    expect(eas.build["play-store"]).toMatchObject({
      extends: "base",
      channel: "production",
      credentialsSource: "local",
      android: { buildType: "app-bundle" },
    });
  });
});
