import { liveClient, liveIt } from "../testing/live";
import { loadInvite, loadMapa, loadMonths, loadTrips } from "./load";

describe("map (local stack)", () => {
  liveIt("reads the month, the map, the trips and the months as plain JSON", async () => {
    const { client, userId } = await liveClient();
    const all = { mapa: await loadMapa(client, userId), trips: await loadTrips(client), months: await loadMonths(client), invite: await loadInvite(client, "00000000-0000-4000-8000-000000000000") };
    expect(all.mapa.month.monthStart).toMatch(/^\d{4}-\d{2}-01$/);
    expect(all.invite).toBeNull();
    expect(JSON.parse(JSON.stringify(all))).toEqual(all);
  });
  liveIt("a failed read is thrown, never an empty map", async () => {
    const { client } = await liveClient();
    await client.auth.signOut();
    await expect(loadMapa(client, "x")).rejects.toThrow();
  });
});
