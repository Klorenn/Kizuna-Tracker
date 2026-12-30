import { newChallengeView } from "@/app/(app)/retos/nuevo/nuevo-data";
import { liveClient, liveIt } from "../testing/live";
import { deudas, editar, nuevo, practica, reto, retos } from "./load";

jest.mock("../lib/supabase", () => ({ supabase: () => null }));
jest.mock("../lib/env", () => ({ env: () => ({ supabaseUrl: "http://127.0.0.1:54321", supabaseAnonKey: "k", apiUrl: "http://localhost:3000" }) }));

/** The saved copy is text: what a loader returns must come back the same. */
const plain = <T,>(x: T): T => {
  expect(JSON.parse(JSON.stringify(x))).toEqual(x);
  return x;
};

describe("retos and deudas (local stack)", () => {
  liveIt("the list, and the detail and the edit form of its challenges", async () => {
    const { client, userId } = await liveClient();
    const list = plain(await retos(client, userId));
    const card = [...list.active, ...list.done].find((c) => c.link !== false);
    if (!card) throw new Error("the seed has an active challenge");
    const d = plain(await reto(card.id)(client, userId));
    if (d?.state !== "open") throw new Error("expected the detail");
    expect(d.title).toContain(" con ");
    expect(d.activity?.mineGrid.weeks).toHaveLength(12);
    expect(plain(await editar(card.id)(client, userId))?.back).toBe(`/retos/${card.id}`);
  });

  liveIt("a challenge that does not exist is null, not an error", async () => {
    const { client, userId } = await liveClient();
    const gone = "00000000-0000-4000-8000-000000000000";
    expect([await reto(gone)(client, userId), await editar(gone)(client, userId), await reto("x")(client, userId)]).toEqual([null, null, null]);
  });

  liveIt("what a new challenge needs", async () => {
    const { client, userId } = await liveClient();
    const data = plain(await nuevo(client, userId));
    const [friend] = data.friends;
    expect(newChallengeView(data, { amigo: friend.id })).toMatchObject({ title: `Retar a ${friend.name.split(" ")[0]}`, back: { href: `/@${friend.username}` } });
    const terms = data.openTerms[friend.id];
    if (terms) expect(newChallengeView(data, { reto: terms.id }).title).toBe("Agregar sub-reto");
    expect(plain(await practica(client, userId)).habits.length).toBeGreaterThan(0);
  });

  liveIt("both sides of a debt see it from their side", async () => {
    const a = await liveClient();
    const b = await liveClient("user_b@example.com");
    const [mine, theirs] = [plain(await deudas(a.client, a.userId)), plain(await deudas(b.client, b.userId))];
    expect(mine.funds).not.toBeNull();
    expect(mine.history.some((d) => d.who === "Tú" || d.to === "tú")).toBe(true);
    // only who collects can mark it
    for (const d of [...mine.history, ...theirs.history]) if (d.to !== "tú") expect(d.action).toBeNull();
  });

  liveIt("a failed read throws instead of coming back empty", async () => {
    const { client, userId } = await liveClient();
    const broken = { from: (t: string) => (t === "habits" ? { select: () => client.from("habits").select("no_such_column") } : client.from(t as never)) };
    await expect(practica(broken as never, userId)).rejects.toThrow("no_such_column");
  });
});
