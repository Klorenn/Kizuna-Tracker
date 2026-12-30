import { onlineManager } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { AppState } from "react-native";
import type { PomodoroEngine } from "./engine";

export const isRunning = (e: PomodoroEngine) => ["focus", "break"].includes(e.get().s.phase);

/**
 * Keeps timers moving while something on screen shows them: settled and sent on mount, when the app comes back and when
 * the network returns, plus a tick each second while a phase runs (it only redraws: the time comes from the stored instants).
 */
export function useHeartbeat(engines: PomodoroEngine[]): void {
  const ref = useRef(engines);
  ref.current = engines;
  const ids = engines.map((e) => e.habitId).join();
  const running = engines.some(isRunning);
  useEffect(() => {
    const kick = () => ref.current.forEach((e) => e.kick());
    const wake = () => {
      ref.current.forEach((e) => (isRunning(e) ? e.tick() : e.reload()));
      kick();
    };
    wake();
    const app = AppState.addEventListener("change", (s) => s === "active" && wake());
    const offline = onlineManager.subscribe((online) => online && kick());
    return () => {
      app.remove();
      offline();
    };
  }, [ids]);
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => ref.current.forEach((e) => isRunning(e) && e.tick()), 1000);
    return () => clearInterval(id);
  }, [running]);
}

/** `Date.now()` re-read every `ms` while `active`: only what calls it re-renders. */
export function useNow(active: boolean, ms = 250): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    setNow(Date.now());
    if (!active) return;
    const id = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(id);
  }, [active, ms]);
  return now;
}
