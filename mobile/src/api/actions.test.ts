const mockAuth = { getSession: jest.fn(), refreshSession: jest.fn(), signOut: jest.fn() };
jest.mock("../lib/supabase", () => ({ supabase: () => ({ auth: mockAuth }) }));
jest.mock("../lib/env", () => ({ env: () => ({ apiUrl: "https://x.test" }) }));
import { AuthRetryableFetchError } from "@supabase/supabase-js";
import { callAction } from "./actions";

const answer = (status: number, body: unknown) => ({ ok: status < 400, status, json: async () => body }) as Response;
const refusal = answer(200, { ok: true, value: { ok: false, error: "Inicia sesión para continuar." } });
const done = answer(200, { ok: true, value: { ok: true } });

beforeEach(() => {
  jest.resetAllMocks();
  mockAuth.getSession.mockResolvedValue({ data: { session: { access_token: "t" } } });
});

describe("a write with a session closed elsewhere", () => {
  it.each([["a refused value", refusal], ["a 401", answer(401, { ok: false })]])("renews it and tries once more after %s", async (_n, first) => {
    mockAuth.refreshSession.mockResolvedValue({ data: { session: { access_token: "t2" } }, error: null });
    const fetcher = jest.fn().mockResolvedValueOnce(first).mockResolvedValueOnce(done);
    await expect(callAction("a.b", [1], fetcher)).resolves.toEqual({ ok: true });
    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(mockAuth.signOut).not.toHaveBeenCalled();
  });
  it("signs this device out when it cannot be renewed", async () => {
    mockAuth.refreshSession.mockResolvedValue({ data: { session: null }, error: { status: 400 } });
    await expect(callAction("a.b", [], jest.fn().mockResolvedValue(refusal))).rejects.toMatchObject({ kind: "session" });
    expect(mockAuth.signOut).toHaveBeenCalledWith({ scope: "local" });
  });
  it("keeps the session when the renewal had no network", async () => {
    mockAuth.refreshSession.mockResolvedValue({ data: { session: null }, error: new AuthRetryableFetchError("x", 0) });
    await expect(callAction("a.b", [], jest.fn().mockResolvedValue(refusal))).rejects.toMatchObject({ kind: "offline" });
    expect(mockAuth.signOut).not.toHaveBeenCalled();
  });
  it("leaves any other refusal alone", async () => {
    const value = { ok: false, error: "Otra cosa" };
    const fetcher = jest.fn().mockResolvedValue(answer(200, { ok: true, value }));
    await expect(callAction("a.b", [], fetcher)).resolves.toEqual(value);
    expect(mockAuth.refreshSession).not.toHaveBeenCalled();
  });
});
