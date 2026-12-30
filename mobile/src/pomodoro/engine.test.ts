import { loadPomodoro, stateKey, type KeyValueStorage } from "@/lib/pomodoro-core";
import type { Send } from "@/lib/pomodoro-sync";
import { createPomodoroEngine } from "./engine";

const MIN = 60_000;
const T0 = Date.UTC(2026, 10, 25, 15, 0, 0);
const flushed = async () => { for (let i = 0; i < 20; i++) await Promise.resolve(); };

/** `mem` is the phone's storage: a second `setup` over it is the app opened again after being killed. */
function setup({ at = T0, mem = new Map<string, string>(), send = async () => ({ ok: false as const, error: "", retry: true }), permission = true }: { at?: number; mem?: Map<string, string>; send?: Send; permission?: boolean } = {}) {
  let clock = at;
  let n = 0;
  let granted = permission;
  const storage: KeyValueStorage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => void mem.set(k, v), removeItem: (k) => void mem.delete(k) };
  /** what the system still has to show */
  const scheduled = new Map<string, { at: number; silent: boolean }>();
  const onPhaseEnd = jest.fn();
  const onCredited = jest.fn();
  const engine = createPomodoroEngine({
    habitId: "h1",
    habitName: "Estudio",
    storage,
    scheduler: {
      schedule: async (x) => {
        if (!granted) return null;
        scheduled.set(`n${++n}`, { at: x.at, silent: x.silent === true });
        return `n${n}`;
      },
      cancel: async (id) => void scheduled.delete(id),
    },
    send,
    now: () => clock,
    newId: () => `id-${++n}`,
    onPhaseEnd,
    onCredited,
  });
  const ends = async () => (await engine.settled(), [...scheduled.values()].map((s) => (s.at - T0) / MIN));
  return { engine, mem, storage, scheduled, ends, onPhaseEnd, onCredited, wait: (ms: number) => (clock += ms), grant: () => (granted = true) };
}

describe("pomodoro engine", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it("schedules each phase end; a pause cancels them and a resume moves them", async () => {
    const t = setup();
    t.engine.start();
    expect(await t.ends()).toEqual([25, 30]);
    t.wait(5 * MIN);
    t.engine.tick();
    t.engine.pause();
    expect(await t.ends()).toEqual([]);
    t.wait(10 * MIN);
    t.engine.resume();
    expect(await t.ends()).toEqual([35, 40]);
    t.engine.finish();
    expect(await t.ends()).toEqual([]);
  });

  it("goes on after the app was killed: the focus closes at its real end, once, and the break runs", async () => {
    const t = setup();
    t.engine.start();
    await t.engine.settled();
    const again = setup({ at: T0 + 27 * MIN, mem: t.mem });
    expect(again.engine.get().s).toMatchObject({ phase: "break", phaseStartedAt: T0 + 25 * MIN, pending: [{ minutes: 25, endedAt: T0 + 25 * MIN }] });
    expect(again.engine.get().session).toMatchObject({ blocks: 1, minutes: 25 });
    const third = setup({ at: T0 + 40 * MIN, mem: t.mem });
    expect(third.engine.get().s.phase).toBe("ready");
    expect(third.engine.get().s.pending).toEqual(again.engine.get().s.pending);
  });

  it("tells a phase end seen live, not one found later, and leaves the due notification alone", async () => {
    const t = setup();
    t.engine.start();
    await t.engine.settled();
    t.wait(25 * MIN - 500);
    t.engine.tick();
    t.wait(1000);
    t.engine.tick();
    expect(t.onPhaseEnd).toHaveBeenCalledTimes(1);
    expect(await t.ends()).toEqual([25, 30]);
    t.wait(60 * MIN);
    t.engine.tick();
    expect(t.engine.get().s.phase).toBe("ready");
    expect(t.onPhaseEnd).toHaveBeenCalledTimes(1);
  });

  it("sends a finished block by itself, keeps it while offline and repeats the same id until it is accepted", async () => {
    const ids: string[] = [];
    let online = false;
    const t = setup({ send: async (_h, b) => (ids.push(b.blockId), online ? { ok: true, credited: true, totalMinutes: 40 } : { ok: false, error: "", retry: true }) });
    t.engine.start();
    t.wait(10 * MIN);
    t.engine.finish();
    await flushed();
    expect(loadPomodoro("h1", t.storage, T0)?.pending).toHaveLength(1);
    online = true;
    t.engine.kick();
    await flushed();
    expect(ids.length).toBeGreaterThan(1);
    expect(new Set(ids).size).toBe(1);
    expect(t.engine.get()).toMatchObject({ s: { pending: [] }, session: { lastStatus: "confirmed" }, total: { minutes: 40 } });
    expect(t.onCredited).toHaveBeenCalledTimes(1);
  });

  it("drops a block the server refuses for good and says it until dismissed", async () => {
    const t = setup({ send: async () => ({ ok: false, error: "Un bloque terminó ayer y ya no se puede sumar.", retry: false, code: "block_expired" }) });
    t.engine.start();
    t.wait(10 * MIN);
    t.engine.finish();
    await flushed();
    expect(t.engine.get()).toMatchObject({ s: { pending: [] }, lines: ["Un bloque terminó ayer y ya no se puede sumar."] });
    t.engine.dismiss();
    expect(t.engine.get().lines).toEqual([]);
  });

  it("muting reschedules without sound; a permission given later schedules what was missing", async () => {
    const t = setup({ permission: false });
    t.engine.start();
    expect(await t.ends()).toEqual([]);
    t.grant();
    t.engine.replan();
    expect(await t.ends()).toEqual([25, 30]);
    t.mem.set("kizuna:pomodoro:config:h1", JSON.stringify({ preset: "25-5", config: { focusMin: 25, breakMin: 5, cycles: 4 }, muted: true }));
    t.engine.replan();
    await t.engine.settled();
    expect([...t.scheduled.values()].map((s) => s.silent)).toEqual([true, true]);
  });

  it("after logout nothing in flight writes the account back", async () => {
    let answer: (v: Awaited<ReturnType<Send>>) => void = () => undefined;
    const t = setup({ send: () => new Promise((r) => { answer = r; }) });
    t.engine.start();
    t.wait(10 * MIN);
    t.engine.finish();
    await t.engine.settled();
    t.engine.stop();
    t.mem.clear();
    answer({ ok: true, credited: true, totalMinutes: 10 });
    await flushed();
    t.engine.start();
    expect(t.mem.size).toBe(0);
  });

  it("a broken stored timer starts idle", () => {
    expect(setup({ mem: new Map([[stateKey("h1"), "{broken"]]) }).engine.get().s.phase).toBe("idle");
  });
});
