import { runBackgroundSync } from "./run";

jest.mock("../hoy/engine", () => ({ syncHoy: jest.fn() }));
jest.mock("../lib/supabase", () => ({ supabase: jest.fn() }));

describe("background sync", () => {
  it("without a session sends nothing and is not a failure", async () => {
    const sync = jest.fn();
    expect(await runBackgroundSync({ userId: async () => null, sync })).toBe(true);
    expect(sync).not.toHaveBeenCalled();
  });
  it("syncs the signed-in account; a queue still pending is a failure Android may retry", async () => {
    const sync = jest.fn(async () => "pending" as const);
    expect(await runBackgroundSync({ userId: async () => "u1", sync })).toBe(false);
    expect(sync).toHaveBeenCalledWith("u1");
  });
  it("sends settings and finished Pomodoro blocks too, also when Hoy is pending", async () => {
    const settings = jest.fn(async () => true);
    const blocks = jest.fn(async () => undefined);
    expect(await runBackgroundSync({ userId: async () => "u1", sync: async () => "done", settings, blocks })).toBe(true);
    expect(await runBackgroundSync({ userId: async () => "u1", sync: async () => "pending", settings, blocks })).toBe(false);
    expect(settings).toHaveBeenCalledTimes(2);
    expect(blocks).toHaveBeenCalledTimes(2);
  });
  it("a session that cannot be read does not throw", async () => {
    expect(await runBackgroundSync({ userId: async () => Promise.reject(new Error("network")) })).toBe(false);
  });
});
