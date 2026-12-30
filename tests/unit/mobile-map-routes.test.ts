import { beforeEach, describe, expect, it, vi } from "vitest";

const verifyJwt = vi.fn();
const rpc = vi.fn();
const adminRpc = vi.fn();
const upload = vi.fn();
const searchPlaces = vi.fn();
vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/bearer", () => ({ verifyJwt: (jwt: string) => verifyJwt(jwt), createBearerClient: () => ({ rpc }) }));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    rpc: adminRpc,
    storage: { from: () => ({ upload, remove: vi.fn(), createSignedUrls: async (paths: string[]) => ({ data: paths.map((path) => ({ path, signedUrl: `https://s/${path}`, error: null })), error: null }) }) },
  }),
}));
vi.mock("@/lib/places", async (orig) => ({ ...(await orig<typeof import("@/lib/places")>()), searchPlaces: (q: string) => searchPlaces(q), addressAt: async () => "Calle 1" }));

import { POST as postPhoto } from "@/app/api/m/outings/[id]/photo/route";
import { POST as postPhotos } from "@/app/api/m/outings/photos/route";
import { GET as getAddress } from "@/app/api/m/places/address/route";
import { GET as getSearch } from "@/app/api/m/places/search/route";

const ID = "11111111-1111-4111-8111-111111111111";
const OTHER = "22222222-2222-4222-8222-222222222222";
const signedIn = { authorization: "Bearer aaa.bbb.ccc" };
// SOI, a minimal scan, EOI
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xda, 0x00, 0x02, 0x01, 0xff, 0xd9]);
const photo = (headers: Record<string, string>) => {
  const body = new FormData();
  body.set("file", new File([JPEG], "a.jpg", { type: "image/jpeg" }));
  return postPhoto(new Request("http://x", { method: "POST", body, headers }), { params: Promise.resolve({ id: ID }) });
};
const photos = (headers: Record<string, string>) => postPhotos(new Request("http://x", { method: "POST", headers, body: JSON.stringify({ ids: [ID, OTHER, "nope"] }) }));

describe("the app's map routes", () => {
  beforeEach(() => {
    for (const fn of [verifyJwt, rpc, adminRpc, upload, searchPlaces]) fn.mockReset();
    verifyJwt.mockResolvedValue({ sub: "u1" });
    upload.mockResolvedValue({ error: null });
    adminRpc.mockResolvedValue({ error: null });
    searchPlaces.mockResolvedValue([]);
  });

  it("all answer 401 without a bearer token and do nothing", async () => {
    const all = await Promise.all([photo({}), photos({}), getSearch(new Request("http://x?q=playa")), getAddress(new Request("http://x?lat=1&lng=1"))]);
    expect(all.map((r) => r.status)).toEqual([401, 401, 401, 401]);
    for (const fn of [rpc, adminRpc, upload, searchPlaces]) expect(fn).not.toHaveBeenCalled();
  });
  it("saves the photo as the person of the token", async () => {
    expect((await photo(signedIn)).status).toBe(200);
    expect(upload.mock.calls[0][0]).toBe(`u1/${ID}.jpg`);
    expect(adminRpc).toHaveBeenCalledWith("set_outing_photo", { p_user_id: "u1", p_outing_id: ID, p_path: `u1/${ID}.jpg` });
  });
  it("signs only the photos the person's own session may read", async () => {
    rpc.mockImplementation(async (_fn: string, a: { p_id: string }) => ({ data: a.p_id === ID ? `u1/${ID}.jpg` : null, error: null }));
    expect(await (await photos(signedIn)).json()).toEqual({ photos: { [ID]: `https://s/u1/${ID}.jpg` } });
    expect(rpc).toHaveBeenCalledTimes(2);
  });
  it("searches places and reads an address", async () => {
    expect(await (await getSearch(new Request("http://x?q=playa", { headers: signedIn }))).json()).toEqual({ places: [] });
    expect(searchPlaces).toHaveBeenCalledWith("playa");
    expect(await (await getAddress(new Request("http://x?lat=1&lng=1", { headers: signedIn }))).json()).toEqual({ address: "Calle 1" });
  });
});
