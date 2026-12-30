import { redirectSystemPath } from "./native-intent";

const r = (path: string) => redirectSystemPath({ path, initial: true });

describe("redirectSystemPath", () => {
  it("drops the app host the widget opens (kizuna://app/<path>) and opens the path", () => {
    expect(r("kizuna://app/habitos/3f2a")).toBe("/habitos/3f2a");
    expect(r("app/retos/9")).toBe("/retos/9");
    expect(r("kizuna://app/perfil?x=1")).toBe("/perfil?x=1");
  });
  it("the bare app host is home", () => {
    expect(r("kizuna://app/")).toBe("/");
    expect(r("kizuna://app")).toBe("/");
  });
  it("opens the native Google Play paywall directly", () => {
    expect(r("kizuna://app/premium")).toBe("/premium");
  });
  it("a path no screen shows goes home", () => {
    expect(r("kizuna://app/admin")).toBe("/");
  });
  it("an unsafe path after the host goes home", () => {
    expect(r("kizuna://app/a/../b")).toBe("/");
  });
  it("leaves every other path alone", () => {
    expect(r("/habitos/3f2a")).toBe("/habitos/3f2a");
    expect(r("kizuna:///habitos/3f2a")).toBe("kizuna:///habitos/3f2a");
    expect(r("/applications")).toBe("/applications");
  });
});
