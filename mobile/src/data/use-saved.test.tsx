import { QueryClientProvider, type QueryClient } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react-native";
import type { ReactNode } from "react";
import { createQueryClient } from "./query-client";
import { useSaved } from "./use-saved";

let mockUser = "u1";
jest.mock("../auth/session", () => ({ useSession: () => ({ session: mockUser ? { user: { id: mockUser } } : null }) }));
jest.mock("../lib/supabase", () => ({ supabase: () => ({}) }));

const client = () => {
  const qc = createQueryClient();
  qc.setDefaultOptions({ queries: { ...qc.getDefaultOptions().queries, retry: false } });
  return qc;
};
const wrap = (qc: QueryClient) => ({ children }: { children: ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>;

describe("useSaved", () => {
  let qc: QueryClient;
  beforeEach(() => {
    mockUser = "u1";
    qc = client();
  });
  afterEach(() => qc.clear());

  it("shows the copy before the network answers, then the new data", async () => {
    qc.setQueryData(["u1", "amigos"], ["Ana"], { updatedAt: 1000 });
    let answer: (v: string[]) => void = () => undefined;
    const { result } = await renderHook(() => useSaved(["amigos"], () => new Promise<string[]>((r) => (answer = r))), { wrapper: wrap(qc) });
    expect(result.current).toMatchObject({ data: ["Ana"], savedAt: 1000, refreshing: true, failed: false });
    await act(async () => answer(["Ana", "Leo"]));
    await waitFor(() => expect(result.current.data).toEqual(["Ana", "Leo"]));
  });

  it("a failed read keeps the copy and says so", async () => {
    qc.setQueryData(["u1", "amigos"], ["Ana"], { updatedAt: 1000 });
    const { result } = await renderHook(() => useSaved(["amigos"], async () => Promise.reject(new Error("network"))), { wrapper: wrap(qc) });
    await waitFor(() => expect(result.current.failed).toBe(true));
    expect(result.current.data).toEqual(["Ana"]);
  });

  it("another account does not see the copy", async () => {
    qc.setQueryData(["u1", "amigos"], ["Ana"]);
    mockUser = "u2";
    const { result } = await renderHook(() => useSaved(["amigos"], () => new Promise<string[]>(() => undefined)), { wrapper: wrap(qc) });
    expect(result.current.data).toBeUndefined();
  });

  it("without a session nothing is asked", async () => {
    mockUser = "";
    const load = jest.fn();
    await renderHook(() => useSaved(["amigos"], load), { wrapper: wrap(qc) });
    expect(load).not.toHaveBeenCalled();
  });
});
