import type { Client } from "../data/use-saved";
import { liveClient, liveIt } from "../testing/live";
import { loadActividad, loadAmigos, loadInvite, loadPeoplePage, loadPersona, loadSuggestions } from "./load";

jest.mock("../lib/env", () => ({ env: () => ({ supabaseUrl: "http://127.0.0.1:54321", supabaseAnonKey: "x", apiUrl: "http://localhost:3000" }) }));

const plain = <T>(x: T): T => {
  expect(JSON.parse(JSON.stringify(x))).toEqual(x);
  return x;
};

describe("friends loaders (local stack: user_a and user_b are friends)", () => {
  let client: Client;
  let userId: string;
  beforeAll(async () => {
    if (process.env.LIVE) ({ client, userId } = await liveClient());
  });

  liveIt("Amigos: the friend with a status line, sorted by name", async () => {
    const r = plain(await loadAmigos(client, userId));
    expect(r.streaksFailed).toBe(false);
    expect(r.friends.find((f) => f.username === "user_b")?.status).toMatch(/racha/i);
    const names = r.friends.map((f) => f.displayName);
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b, "es")));
  });

  liveIt("Actividad: a page of friends' check-ins, and the next one does not repeat it", async () => {
    const other = await liveClient("user_b@example.com");
    const first = plain(await loadActividad(other.client, other.userId));
    expect(first.items.length).toBeGreaterThan(0);
    expect(first.items.every((e) => e.person.id !== other.userId)).toBe(true);
    if (!first.next) return;
    const ids = new Set(first.items.map((e) => e.id));
    const next = plain(await loadActividad(other.client, other.userId, { cursor: first.next }));
    expect(next.items.length).toBeGreaterThan(0);
    expect(next.items.some((e) => ids.has(e.id))).toBe(false);
  });

  liveIt("Explorar and Sugerencias", async () => {
    const page = plain(await loadPeoplePage(client, null, 0, 5));
    expect(page).toMatchObject({ hasMore: true });
    expect(page.people).toHaveLength(5);
    expect(plain(await loadPeoplePage(client, "zzzz_nadie")).people).toEqual([]);
    const some = plain(await loadSuggestions(client));
    expect(some.length).toBeLessThanOrEqual(3);
    expect(some.every((p) => p.relation === "none")).toBe(true);
  });

  liveIt("/@usuario: a friend, yourself, a stranger and nobody", async () => {
    const friend = plain(await loadPersona(client, userId, "user_b"));
    expect(friend).toMatchObject({ view: "friend", friend: { username: "user_b" }, data: { failed: [] } });
    expect(friend.view === "friend" && friend.ownActivity?.weeks).toHaveLength(12);
    expect(plain(await loadPersona(client, userId, "user_a"))).toMatchObject({ view: "public", state: "self" });
    expect(plain(await loadPersona(client, userId, "nadie_aqui"))).toEqual({ view: "unavailable" });
    const [someone] = (await loadPeoplePage(client, null)).people.filter((p) => p.relation === "none");
    if (someone) expect(["unavailable", "public"]).toContain(plain(await loadPersona(client, userId, someone.username)).view);
  });

  liveIt("invite: a code that does not exist is null", async () => {
    expect(await loadInvite(client, "no_existe")).toBeNull();
  });
});
