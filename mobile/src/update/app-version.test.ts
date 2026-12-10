import { compareSemver, fetchMinAndroidVersion, needsUpdate, parseSemver } from "./app-version";

describe("parseSemver", () => {
  it("reads x.y.z", () => {
    expect(parseSemver("1.1.4")).toEqual([1, 1, 4]);
    expect(parseSemver(" 10.0.12 ")).toEqual([10, 0, 12]);
  });
  it("refuses anything else", () => {
    for (const v of ["1.1", "1.1.4.2", "v1.1.4", "1.1.4-beta", "", "a.b.c", null, undefined]) expect(parseSemver(v)).toBeNull();
  });
});

describe("compareSemver", () => {
  it("compares numerically, part by part", () => {
    expect(compareSemver("1.1.4", "1.1.4")).toBe(0);
    expect(compareSemver("1.1.4", "1.1.5")).toBe(-1);
    expect(compareSemver("1.2.0", "1.1.9")).toBe(1);
    expect(compareSemver("1.10.0", "1.9.0")).toBe(1);
    expect(compareSemver("2.0.0", "10.0.0")).toBe(-1);
  });
  it("is null when either side is not a version", () => {
    expect(compareSemver("1.1", "1.1.4")).toBeNull();
    expect(compareSemver("1.1.4", "x")).toBeNull();
  });
});

describe("needsUpdate", () => {
  it("only when the installed version is below the minimum", () => {
    expect(needsUpdate("1.1.4", "1.1.5")).toBe(true);
    expect(needsUpdate("1.1.4", "1.1.4")).toBe(false);
    expect(needsUpdate("1.2.0", "1.1.5")).toBe(false);
  });
  it("fails open: no minimum or an unreadable version never blocks", () => {
    expect(needsUpdate("1.1.4", null)).toBe(false);
    expect(needsUpdate(null, "9.9.9")).toBe(false);
    expect(needsUpdate(undefined, "9.9.9")).toBe(false);
    expect(needsUpdate("1.1.4", "garbage")).toBe(false);
  });
});

describe("fetchMinAndroidVersion", () => {
  type Res = { data: unknown; error: unknown };
  const client = (result: Res) => ({ rpc: jest.fn(async (): Promise<Res> => result) });
  it("reads min_android_version from get_app_settings", async () => {
    const c = client({ data: [{ min_android_version: "1.1.5" }], error: null });
    await expect(fetchMinAndroidVersion(c)).resolves.toBe("1.1.5");
    expect(c.rpc).toHaveBeenCalledWith("get_app_settings");
  });
  it("is null when unset, on an error, on a throw, or on garbage", async () => {
    await expect(fetchMinAndroidVersion(client({ data: [{ min_android_version: null }], error: null }))).resolves.toBeNull();
    await expect(fetchMinAndroidVersion(client({ data: null, error: { message: "x" } }))).resolves.toBeNull();
    await expect(fetchMinAndroidVersion({ rpc: jest.fn(async (): Promise<Res> => Promise.reject(new Error("offline"))) })).resolves.toBeNull();
    await expect(fetchMinAndroidVersion(client({ data: [{ min_android_version: "latest" }], error: null }))).resolves.toBeNull();
    await expect(fetchMinAndroidVersion(client({ data: [], error: null }))).resolves.toBeNull();
  });
});
