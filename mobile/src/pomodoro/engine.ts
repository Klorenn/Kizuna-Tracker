import { initialPomodoro, pomodoroReducer, type PomodoroConfig, type TimerMode } from "@/domain/pomodoro";
import {
  configFor,
  EMPTY_SESSION,
  isFreshEnd,
  loadPomodoro,
  loadPrefs,
  loadSession,
  pomodoroBoxReducer,
  reconcileSession,
  saveSession,
  savePomodoro,
  sessionAfter,
  type KeyValueStorage,
  type PomodoroAction,
  type PomodoroBox,
} from "@/lib/pomodoro-core";
import { createRetryScheduler, flushPendingDetailed, reportLines, type Send } from "@/lib/pomodoro-sync";
import type { ScheduleInput } from "./notifications";
import { planNotifications } from "./plan";

export type EngineDeps = {
  habitId: string;
  habitName: string;
  storage: KeyValueStorage;
  /** the phone did not open its storage: the timer lives in memory only */
  degraded?: boolean;
  scheduler: { schedule(input: ScheduleInput): Promise<string | null>; cancel(notificationId: string): Promise<void> };
  send: Send;
  now: () => number;
  newId: () => string;
  /** a focus or a rest ended while the app was looking */
  onPhaseEnd?: () => void;
  /** the server accepted a block */
  onCredited?: () => void;
};

export type PomodoroView = PomodoroBox & {
  /** what the server refused or why blocks wait, until it is dismissed */
  lines: string[];
  /** today's total after the last accepted block, and when it was answered */
  total: { minutes: number; at: number } | null;
  /** this phone would not keep the timer */
  problem: boolean;
};

const notifKey = (habitId: string) => `kizuna:pomodoro:notif:${habitId}`;
type Scheduled = { key: string; at: number; id: string | null };

/**
 * The timer of one habit: the web's pure reducer over this phone's storage. Everything is saved on every change and
 * derives from stored instants, so a killed app goes on where it was. It keeps one scheduled notification per phase end in
 * step with the state, and sends finished blocks by itself (safe to repeat: the server knows them by id), waiting longer
 * after each failure. The screen and Hoy's banner share the same engine, so there is a single writer.
 */
export function createPomodoroEngine(deps: EngineDeps) {
  const { habitId, storage } = deps;
  let habitName = deps.habitName;
  let dead = false;
  let lastTick: number | null = null;
  let queue: Promise<void> = Promise.resolve();
  let view: PomodoroView = { ...read(), lines: [], total: null, problem: deps.degraded === true };
  const listeners = new Set<() => void>();
  const sender = createRetryScheduler({ run: flush });

  /** The stored timer, with whatever ended while the app was away already settled. */
  function read(): PomodoroBox {
    const now = deps.now();
    lastTick = now;
    const stored = loadPomodoro(habitId, storage, now);
    const tally = loadSession(habitId, storage);
    if (!stored) {
      const prefs = loadPrefs(habitId, storage);
      return { s: initialPomodoro(habitId, configFor(prefs.mode, prefs), prefs.mode), session: tally };
    }
    const s = pomodoroReducer(stored, { type: "tick", at: now });
    const box = { s, session: sessionAfter(stored, s, reconcileSession(stored, tally)) };
    if (s !== stored) {
      savePomodoro(s, storage);
      saveSession(habitId, box.session, storage);
    }
    return box;
  }

  function set(patch: Partial<PomodoroView>) {
    if (dead) return;
    view = { ...view, ...patch };
    for (const l of [...listeners]) l();
  }

  function dispatch(a: PomodoroAction) {
    if (dead) return;
    const box = pomodoroBoxReducer(view, a);
    if (box.s === view.s && box.session === view.session) return;
    let kept = savePomodoro(box.s, storage);
    if (box.session !== view.session) kept = saveSession(habitId, box.session, storage) && kept;
    const queued = box.s.pending.some((p) => !view.s.pending.includes(p));
    set({ s: box.s, session: box.session, problem: deps.degraded === true || !kept });
    sync();
    if (queued) sender.kick();
  }

  function sync() {
    queue = queue.then(syncNotifications).catch(() => undefined);
  }
  async function syncNotifications(): Promise<void> {
    if (dead) return;
    let known: Scheduled[] = [];
    try {
      const raw: unknown = JSON.parse(storage.getItem(notifKey(habitId)) ?? "[]");
      if (Array.isArray(raw)) known = raw as Scheduled[];
    } catch {
      // unreadable: plan again
    }
    const now = deps.now();
    const silent = loadPrefs(habitId, storage).muted;
    const plan = planNotifications(view.s, habitName, now).map((i) => ({ ...i, key: `${i.at}|${i.title}|${silent}` }));
    // one whose time has come is left alone: the system may still be about to show it
    for (const n of known) if (n.id && n.at > now && !plan.some((p) => p.key === n.key)) await deps.scheduler.cancel(n.id);
    const next: Scheduled[] = [];
    for (const { key, at, title, body } of plan)
      next.push(known.find((n) => n.key === key) ?? { key, at, id: await deps.scheduler.schedule({ at, habitId, title, body, silent }) });
    if (dead) {
      for (const n of next) if (n.id) await deps.scheduler.cancel(n.id);
      return;
    }
    if (next.length > 0) storage.setItem(notifKey(habitId), JSON.stringify(next));
    else if (known.length > 0) storage.removeItem(notifKey(habitId));
  }

  async function flush(): Promise<boolean> {
    if (dead || view.s.pending.length === 0) return false;
    const topic = loadPrefs(habitId, storage).topic.trim() || null;
    // the zone only feeds the report's informational `late`: the server decides which day a block counts for
    const report = await flushPendingDetailed(view.s, deps.send, topic, { timeZone: "UTC", now: deps.now() });
    if (dead) return false;
    for (const e of report.events) dispatch(e);
    const lines = reportLines(report);
    if (lines.length > 0) set({ lines: [...new Set([...view.lines, ...lines])] });
    if (report.totalMinutes !== null) set({ total: { minutes: report.totalMinutes, at: deps.now() } });
    if (report.events.some((e) => e.type === "confirm")) deps.onCredited?.();
    return report.retryable > 0;
  }

  const at = () => deps.now();
  sync();
  return {
    habitId,
    get: (): PomodoroView => view,
    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    /** Reads the stored timer again: a rest or a summary left for a day starts over. */
    reload() {
      if (dead || view.problem) return;
      set(read());
      sync();
    },
    /** Every second while a phase runs, and when the app comes back. */
    tick() {
      const now = at();
      const prev = lastTick;
      const before = view.s;
      lastTick = now;
      dispatch({ type: "tick", at: now });
      const s = view.s;
      if (s.phase === before.phase) return;
      const block = before.phase === "focus" ? s.pending.find((p) => !before.pending.includes(p)) : undefined;
      const ended = before.phase === "focus" ? block?.endedAt : s.phaseStartedAt;
      if (typeof ended === "number" && isFreshEnd(prev, ended, now)) deps.onPhaseEnd?.();
    },
    start: () => dispatch({ type: "start", at: at(), blockId: deps.newId(), blockIds: [deps.newId(), deps.newId(), deps.newId()] }),
    pause: () => dispatch({ type: "pause", at: at() }),
    resume: () => dispatch({ type: "resume", at: at() }),
    skip: () => dispatch({ type: "skip", at: at(), blockId: deps.newId() }),
    finish: () => dispatch({ type: "finish", at: at() }),
    reset: () => dispatch({ type: "reset" }),
    configure: (config: PomodoroConfig, mode?: TimerMode) => dispatch({ type: "configure", config, mode }),
    setMode: (mode: TimerMode, config: PomodoroConfig) => dispatch({ type: "setMode", mode, config }),
    /** Pending blocks of a habit that no longer takes time. */
    discard: () => view.s.pending.forEach((p) => dispatch({ type: "drop", blockId: p.blockId })),
    dismiss: (line?: string) => {
      if (view.lines.length > 0) set({ lines: line === undefined ? [] : view.lines.filter((l) => l !== line) });
    },
    /** Sends what is pending now. */
    kick: () => sender.kick(),
    /** One try, awaited: the background task ends when it does. */
    sendNow: () => flush().catch(() => true),
    /** Plans the notifications again after the mute or the permission changed. */
    replan() {
      try {
        const known = JSON.parse(storage.getItem(notifKey(habitId)) ?? "[]") as Scheduled[];
        storage.setItem(notifKey(habitId), JSON.stringify(known.filter((n) => n.id !== null)));
      } catch {
        // planned from scratch
      }
      sync();
    },
    rename(name: string) {
      habitName = name;
    },
    /** Resolves when the notifications of every change so far are done. */
    settled: () => queue,
    /** Logout: nothing in flight may write or schedule for this account again. */
    stop() {
      dead = true;
      sender.stop();
    },
  };
}

export type PomodoroEngine = ReturnType<typeof createPomodoroEngine>;
