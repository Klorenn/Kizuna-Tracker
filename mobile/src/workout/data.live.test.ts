import type { LocalDate } from "@/domain/types";
import { liveClient, liveIt } from "../testing/live";
import { loadRoutines, loadWorkoutDay } from "./data";

describe("workout and routines (local stack)", () => {
  liveIt("reads the catalog and the routines as plain JSON", async () => {
    const { client } = await liveClient();
    const r = await loadRoutines(client);
    expect(r.exercises.length).toBeGreaterThan(20);
    expect(JSON.parse(JSON.stringify(r))).toEqual(r);
  });
  liveIt("reads a day of a workout habit as plain JSON, and null for a habit that is not ours", async () => {
    const { client, userId } = await liveClient();
    expect(await loadWorkoutDay(client, userId, "00000000-0000-4000-8000-000000000000", "2026-12-01" as LocalDate)).toBeNull();
    const { data } = await client.from("checkins").select("habit_id,local_date,habits!inner(log_type,archived_at)").eq("user_id", userId).eq("habits.log_type", "workout").is("habits.archived_at", null).is("rejected_at", null).limit(1);
    if (!data?.length) return console.warn("no workout check-in in the local data: the full day was not read");
    const day = await loadWorkoutDay(client, userId, data[0].habit_id, data[0].local_date as LocalDate);
    expect(day?.log?.exercises.length).toBeGreaterThan(20);
    expect(JSON.parse(JSON.stringify(day))).toEqual(day);
  });
});
