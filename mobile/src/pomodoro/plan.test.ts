import { initialPomodoro, pomodoroReducer, type PomodoroState } from "@/domain/pomodoro";
import { planNotifications } from "./plan";

const MIN = 60_000;
const T0 = Date.UTC(2026, 10, 25, 15, 0, 0);
const ids: [string, string, string] = ["a", "b", "c"];
const run = (mode: "pomodoro" | "timer" | "stopwatch", cycles: number | null = 4): PomodoroState =>
  pomodoroReducer(initialPomodoro("h1", { focusMin: 25, breakMin: 5, cycles }, mode), { type: "start", at: T0, blockId: "b1", blockIds: ids });

describe("planNotifications: one local notification per phase end", () => {
  it("nothing while idle, ready or done", () => {
    expect(planNotifications(initialPomodoro("h1", { focusMin: 25, breakMin: 5, cycles: 4 }), "Estudio", T0)).toEqual([]);
    expect(planNotifications({ ...run("pomodoro"), phase: "ready" }, "Estudio", T0)).toEqual([]);
  });
  it("pomodoro focus: the focus end and, because the break follows by itself, the break end too", () => {
    const p = planNotifications(run("pomodoro"), "Estudio", T0 + MIN);
    expect(p.map((i) => i.at)).toEqual([T0 + 25 * MIN, T0 + 30 * MIN]);
    expect(p[0]).toMatchObject({ title: "Terminó el foco", body: "25 min de foco en Estudio. Toma un descanso." });
    expect(p[1]).toMatchObject({ title: "Terminó el descanso", body: "Listo para otra ronda." });
  });
  it("last round of a pomodoro: only the focus end, no break after it", () => {
    const p = planNotifications(run("pomodoro", 1), "Estudio", T0);
    expect(p).toHaveLength(1);
    expect(p[0].body).toBe("25 min de foco en Estudio.");
  });
  it("break: just the break end", () => {
    const brk = { ...run("pomodoro"), phase: "break" as const, phaseStartedAt: T0 + 25 * MIN, blockId: null };
    const p = planNotifications(brk, "Estudio", T0 + 26 * MIN);
    expect(p.map((i) => i.at)).toEqual([T0 + 30 * MIN]);
  });
  it("paused: nothing is scheduled; resuming moves the end by the time paused", () => {
    const paused = pomodoroReducer(run("pomodoro"), { type: "pause", at: T0 + 10 * MIN });
    expect(planNotifications(paused, "Estudio", T0 + 11 * MIN)).toEqual([]);
    const resumed = pomodoroReducer(paused, { type: "resume", at: T0 + 15 * MIN });
    expect(planNotifications(resumed, "Estudio", T0 + 15 * MIN)[0].at).toBe(T0 + 30 * MIN);
  });
  it("timer: one end; stopwatch: the 4 hour cap", () => {
    expect(planNotifications(run("timer"), "Estudio", T0).map((i) => i.at)).toEqual([T0 + 25 * MIN]);
    const sw = planNotifications(run("stopwatch"), "Estudio", T0);
    expect(sw.map((i) => i.at)).toEqual([T0 + 240 * MIN]);
    expect(sw[0].title).toBe("Cronómetro detenido");
  });
  it("a moment already past is not scheduled, and time passing alone does not move the ends", () => {
    expect(planNotifications(run("timer"), "Estudio", T0 + 26 * MIN)).toEqual([]);
    expect(planNotifications(run("pomodoro"), "Estudio", T0 + 5000)).toEqual(planNotifications(run("pomodoro"), "Estudio", T0));
  });
});
