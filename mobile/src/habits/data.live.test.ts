import { localDate } from "@/domain/dates";
import { loadViewerProfile } from "@/lib/viewer";
import { liveClient, liveIt } from "../testing/live";
import { loadArchived, loadHabitDetail, loadHabitDraft, loadHabitMonth, loadHabitMonths, loadMetas } from "./data";

// the live client hangs on the HEAD requests of a `count` (curl -X HEAD waits for a body): these two have their own web tests
jest.mock("@/lib/habit-challenge-lock", () => ({ habitInOpenChallenge: async () => false }));
jest.mock("@/lib/today-entry", () => ({ countLogged: async () => ({ ok: true, logged: true }) }));

const plain = (x: unknown) => expect(JSON.parse(JSON.stringify(x))).toEqual(x);
const NOBODY = "00000000-0000-4000-8000-000000000000";

describe("habit loaders (local stack)", () => {
  liveIt("the page, month, months and draft of every kind of habit are plain JSON", async () => {
    const { client, userId } = await liveClient();
    const { data } = await client.from("habits").select("id,log_type").eq("user_id", userId).is("archived_at", null).order("created_at");
    // one habit of each kind of log
    const byType = new Map((data ?? []).map((h) => [h.log_type, h.id]));
    expect(byType.size).toBeGreaterThan(0);
    const month = localDate(new Date(), (await loadViewerProfile(client as never, userId))!.timezone).slice(0, 7);
    for (const [type, id] of byType) {
      const detail = await loadHabitDetail(client, userId, id);
      expect(detail).toMatchObject({ id, logType: type, goals: { ok: true } });
      expect(detail!.weeks).toHaveLength(8);
      if (type !== "none") expect(detail!.progress?.kind).toBe(type);
      const days = await loadHabitMonth(client, userId, id, month);
      expect(Object.keys(days).length).toBeGreaterThan(0);
      const months = await loadHabitMonths(client, userId, id);
      expect(months[0].month).toBe(month);
      const draft = await loadHabitDraft(client, userId, id);
      expect(draft).toMatchObject({ scheduled: false, draft: { name: detail!.name, logType: type } });
      [detail, days, months, draft].forEach(plain);
    }
  }, 60_000);

  liveIt("a habit that is not there is null, never an error", async () => {
    const { client, userId } = await liveClient();
    expect(await loadHabitDetail(client, userId, NOBODY)).toBeNull();
    expect(await loadHabitDraft(client, userId, NOBODY)).toBeNull();
  }, 20_000);

  liveIt("archived habits and metas are plain JSON", async () => {
    const { client, userId } = await liveClient();
    plain(await loadArchived(client, userId));
    const metas = await loadMetas(client, userId);
    expect(metas.outings.ok).toBe(true);
    plain(metas);
  }, 20_000);
});
