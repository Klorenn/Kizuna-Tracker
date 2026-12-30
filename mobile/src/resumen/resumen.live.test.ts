import { loadCardioData, loadQuantityData, loadReadingData, loadTimeData, loadWatchData } from "@/lib/logs-data";
import { liveClient, liveIt } from "../testing/live";
import { loadExercise } from "./EjercicioScreen";
import { readGym } from "./GimnasioScreen";
import { loadResumen, loadResumenMonth } from "./load";
import { loadLogs } from "./logs";
import { loadPeso } from "./PesoScreen";

const plain = (x: unknown) => expect(JSON.parse(JSON.stringify(x))).toEqual(x);

describe("resumen loaders (local stack)", () => {
  liveIt("Resumen and one month of its calendar", async () => {
    const { client, userId } = await liveClient();
    const data = await loadResumen(client, userId);
    plain(data);
    expect(data.freezes).not.toBeNull();
    const month = await loadResumenMonth(client, userId, data, data.cardsMonth);
    plain(month);
    expect(data.habits.length === 0 || Object.keys(month.days).length > 0).toBe(true);
  });

  liveIt("every detail view", async () => {
    const { client, userId } = await liveClient();
    for (const read of [loadReadingData, loadTimeData, loadWatchData, loadCardioData, readGym]) {
      const copy = await loadLogs<unknown>(client, userId, (c, u, from) => read(c as never, u, from));
      plain(copy);
      expect(copy.timezone).toBeTruthy();
    }
    plain(await loadLogs(client, userId, (c, u, from) => loadQuantityData(c as never, u, "11111111-1111-4111-8111-111111111111", from)));
    plain(await loadPeso(client, userId));
  });

  liveIt("an exercise of the catalog, and none for an unknown id", async () => {
    const { client, userId } = await liveClient();
    const { data } = await client.from("exercises").select("id,name").is("user_id", null).limit(1).single();
    const x = await loadExercise(client, userId, data!.id);
    plain(x);
    expect(x.exercise?.name).toBe(data!.name);
    expect(await loadExercise(client, userId, "11111111-1111-4111-8111-111111111111")).toEqual({ exercise: null });
    expect(await loadExercise(client, userId, "nada")).toEqual({ exercise: null });
  });
});
