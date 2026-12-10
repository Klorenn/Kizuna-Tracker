import { createPushReporter } from "./report-error";

const ok = () => jest.fn(async () => ({ status: 204 }));

describe("push error reporter", () => {
  it("posts the failure to /api/client-errors with the native user agent", async () => {
    const fetchFn = ok();
    const report = createPushReporter("https://kizuna.test", "KizunaNative/1", fetchFn);
    await report("token", new Error("Default FirebaseApp is not initialized"));
    expect(fetchFn).toHaveBeenCalledWith("https://kizuna.test/api/client-errors", {
      method: "POST",
      headers: { "Content-Type": "application/json", "User-Agent": "KizunaNative/1" },
      body: JSON.stringify({ kind: "error", message: "push token: Default FirebaseApp is not initialized", path: "/native/push" }),
    });
  });
  it("reports each stage once per run (no flood from foreground syncs)", async () => {
    const fetchFn = ok();
    const report = createPushReporter("https://kizuna.test", "KizunaNative/1", fetchFn);
    await report("token", new Error("a"));
    await report("token", new Error("b"));
    await report("register", new Error("c"));
    expect(fetchFn).toHaveBeenCalledTimes(2);
  });
  it("accepts a non-Error value and never throws when the report itself fails", async () => {
    const fetchFn = jest.fn(async () => {
      throw new Error("offline");
    });
    const report = createPushReporter("https://kizuna.test", "KizunaNative/1", fetchFn);
    await expect(report("register", "weird")).resolves.toBeUndefined();
    expect(JSON.parse((fetchFn.mock.calls[0] as unknown as [string, { body: string }])[1].body).message).toBe("push register: weird");
  });
});
