import { loadCheckinExportCsv } from "@/lib/checkin-export-data";
import { liveClient, liveIt } from "../testing/live";
import { loadAjustes, loadComentarios, loadPerfil } from "./data";

const plain = (x: unknown) => expect(JSON.parse(JSON.stringify(x))).toEqual(x);

describe("profile loaders (local stack)", () => {
  liveIt("Perfil: every part read, plain JSON", async () => {
    const { client, userId } = await liveClient();
    const p = await loadPerfil(client, userId);
    expect(p.profile.id).toBe(userId);
    expect(p.progress!.strip.length).toBeGreaterThan(0);
    expect(p.progress!.activity.weeks).toHaveLength(12);
    expect([p.goals, p.body, p.freezes].every((x) => x !== null)).toBe(true);
    plain(p);
  }, 30_000);
  liveIt("Ajustes and Comentarios: every part read, plain JSON", async () => {
    const { client, userId } = await liveClient();
    const a = await loadAjustes(client, userId);
    expect(a).toEqual({ profile: expect.objectContaining({ id: userId }), discoverable: expect.any(Boolean), notify: expect.objectContaining({ reminder: expect.any(Boolean) }), devices: expect.any(Array), hasPlus: expect.any(Boolean) });
    plain(a);
    plain(await loadComentarios(client));
  }, 30_000);
  liveIt("the CSV built on the phone has the person's check-ins", async () => {
    const { client, userId } = await liveClient();
    expect((await loadCheckinExportCsv(client, userId)).split("\r\n")[0]).toBe('\uFEFF"fecha","hábito","registrado_en"');
  }, 30_000);
});
