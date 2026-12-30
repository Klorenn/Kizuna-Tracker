import { loadMyFundDebts } from "@/lib/groups-fines-data";
import { liveClient, liveIt } from "../testing/live";
import { loadDetail, loadExplorePage, loadGroups, loadHabitOptions, loadInvite, loadPublicView, loadWallPage, must } from "./data";
import { loadGroupBoard, loadGroupHistory, loadGroupWeek } from "@/lib/groups-data";
import { loadGroupFineState, loadGroupFund, loadGroupRejected } from "@/lib/groups-fines-data";

jest.mock("../lib/supabase", () => ({ supabase: jest.fn() }));
jest.mock("../lib/env", () => ({ env: () => ({ apiUrl: "http://api" }) }));
const NOBODY = "00000000-0000-4000-8000-000000000000";

const plain = (x: unknown) => expect(JSON.parse(JSON.stringify(x))).toEqual(x);

describe("groups (local stack)", () => {
  liveIt("the list, the habits to link, Explorar and the funds are plain JSON", async () => {
    const { client, userId } = await liveClient();
    for (const x of [await loadGroups(client), await loadHabitOptions(client, userId), await loadExplorePage(client, null, 0), must(await loadMyFundDebts(client))]) plain(x);
  });
  liveIt("every read of a group the person is in is plain JSON", async () => {
    const { client } = await liveClient();
    const groups = await loadGroups(client);
    console.info("groups of user_a:", groups.length);
    for (const { id } of groups) {
      const detail = await loadDetail(client, id);
      expect(detail?.id).toBe(id);
      const history = must(await loadGroupHistory(id, undefined, client));
      const reads = [await loadGroupBoard(id, client), await loadGroupFineState(id, client), await loadGroupFund(id, client), await loadGroupRejected(id, client), ...(history[0] ? [await loadGroupWeek(id, history[0].weekStart, client)] : [])];
      [detail, history, await loadWallPage(client, id, null), await loadPublicView(client, id), ...reads.map((r) => must(r as never))].forEach(plain);
    }
  }, 60_000);
  liveIt("a group that does not exist is null, not an error", async () => {
    const { client } = await liveClient();
    expect(await loadDetail(client, NOBODY)).toBeNull();
    expect(await loadPublicView(client, NOBODY)).toEqual({ member: false, preview: null });
  });
});

describe("loadInvite", () => {
  const client = { auth: { getSession: async () => ({ data: { session: { access_token: "jwt" } } }) } } as never;
  const answer = (status: number, body: unknown = {}) => jest.fn(async () => ({ ok: status < 300, status, json: async () => body }) as Response);
  it("asks with the canonical code and the session, and tells apart gone, blocked and failed", async () => {
    const found = answer(200, { ok: true, invite: { preview: { name: "Gym" }, memberGroupId: null, fine: null } });
    expect(await loadInvite(client, "k7qm-4pxd", found)).toEqual({ kind: "found", preview: { name: "Gym" }, memberGroupId: null, fine: null });
    expect(found).toHaveBeenCalledWith("http://api/api/m/group-invite?code=K7QM4PXD", { headers: { Authorization: "Bearer jwt" } });
    expect(await loadInvite(client, "K7QM4PXD", answer(200, { ok: true, invite: null }))).toEqual({ kind: "gone" });
    expect(await loadInvite(client, "K7QM4PXD", answer(429))).toEqual({ kind: "blocked" });
    await expect(loadInvite(client, "K7QM4PXD", answer(503))).rejects.toThrow();
    const never = answer(200);
    expect(await loadInvite(client, "nope", never)).toEqual({ kind: "gone" });
    expect(never).not.toHaveBeenCalled();
  });
});
