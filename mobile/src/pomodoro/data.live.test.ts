import { liveClient, liveIt } from "../testing/live";
import { loadTimerHabit } from "./data";

describe("timer habit (local stack)", () => {
  liveIt("reads a time habit with today's minutes as plain JSON, and null for one that is not ours", async () => {
    const { client, userId } = await liveClient();
    const { data } = await client.from("habits").select("id").eq("user_id", userId).eq("log_type", "time").is("archived_at", null).limit(1);
    const habit = await loadTimerHabit(client, userId, data?.[0]?.id ?? "00000000-0000-4000-8000-000000000000");
    if (data?.length) expect(habit).toMatchObject({ id: data[0].id, minutes: expect.any(Number) });
    else expect(habit).toBeNull();
    expect(JSON.parse(JSON.stringify(habit))).toEqual(habit);
    expect(await loadTimerHabit(client, userId, "00000000-0000-4000-8000-000000000000")).toBeNull();
  });
});
