import { liveClient, liveIt } from "../testing/live";
import { loadMe } from "./viewer";

describe("viewer (local stack)", () => {
  liveIt("reads the person's own profile as plain JSON", async () => {
    const { client, userId } = await liveClient();
    const me = await loadMe(client, userId);
    expect(me.username).toBe("user_a");
    expect(JSON.parse(JSON.stringify(me))).toEqual(me);
  });
});
