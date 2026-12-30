import { useCallback, useEffect, useRef, useState } from "react";
import { celebratedHabit, completedMealsHabit, isWaterHabit, waterGoalBody, type Celebration, type HoyRowState, type HoyState } from "@/domain/day-complete";
import type { TodayRow } from "@/domain/today";
import { celebrationsHeld, holdCelebrations, onCelebrationsReleased, takeReading } from "@/lib/celebration-bus";
import { watchStep, type Shown } from "@/lib/celebration-watch";
import { FIRST_CHECKIN_KEY, shouldCelebrateFirstCheckin } from "@/lib/first-day";
import type { CatAsset } from "../components/Cat";
import { readFlag, writeFlag } from "../data/device-flags";
import { BookDoneSheet } from "../logs/BookDoneSheet";
import { ReadingDoneSheet } from "../logs/ReadingDoneSheet";
import { CelebrationSheet, Txt } from "../ui";
import { hoyGeneration } from "./store";

const COPY: Record<Exclude<Celebration, "book" | "reading">, { title: string; body: string; asset: CatAsset }> = {
  day: { title: "Día completo", body: "Completaste todos tus hábitos de hoy.", asset: "jump" },
  meals: { title: "Comidas del día completas", body: "Marcaste todas tus comidas de hoy.", asset: "eat" },
  rest: { title: "Descanso registrado", body: "Marcaste tu descanso de hoy.", asset: "sleep" },
  water: { title: "¡Meta de agua cumplida!", body: "Bien hidratado hoy 💧", asset: "jump" },
  study: { title: "Estudio registrado", body: "Marcaste tu estudio de hoy.", asset: "code" },
};

/** Shown while the app runs: undo and redo does not celebrate again. Another account starts over (`hoyGeneration`). */
const claimed = new Set<string>();

function claim(kind: Celebration, before: HoyState, next: HoyState, today: string): boolean {
  if (kind === "book" || kind === "reading") return true; // they follow an explicit save
  const scope = kind === "meals" ? completedMealsHabit(before, next) : kind === "day" ? "day" : celebratedHabit(kind, before, next);
  const key = `${hoyGeneration()}:${kind}:${scope}:${today}`;
  if (claimed.has(key)) return false;
  claimed.add(key);
  return true;
}

export const rowState = (r: TodayRow): HoyRowState => ({
  id: r.id,
  preset: r.preset,
  hasItems: r.items.length > 0,
  done: r.done,
  icon: r.icon,
  target: r.quantity?.config.unit === "ml" ? r.quantity.config.target : undefined,
  name: r.name,
  unit: r.quantity?.config.unit,
  unitLabel: r.quantity?.config.label,
});

/** Opens one sheet when a tap completes something. The first state seen (and the first of each day) never celebrates. */
export function DayCompleteWatcher({ today, done, total, rows }: { today: string; done: number; total: number; rows: TodayRow[] }) {
  const prev = useRef<{ today: string; state: HoyState } | null>(null);
  const [shown, setShown] = useState<Shown | null>(null);
  const last = useRef<Shown>({ kind: "day", reading: null });
  const latest = useRef<HoyState>({ done, total, rows: [] });
  latest.current = { done, total, rows: rows.map(rowState) };
  const evaluate = useCallback(() => {
    const before = prev.current?.today === today ? prev.current.state : null;
    const step = watchStep(before, latest.current, { held: celebrationsHeld, take: takeReading, claim: (kind, a, b) => claim(kind, a, b, today) });
    prev.current = step.prev ? { today, state: step.prev } : null;
    if (step.show) {
      last.current = step.show;
      setShown(step.show);
    }
  }, [today]);
  useEffect(evaluate, [done, total, rows, evaluate]);
  useEffect(() => onCelebrationsReleased(evaluate), [evaluate]);
  const close = useCallback(() => setShown(null), []);
  const { kind, reading } = shown ?? last.current;
  const open = shown !== null;
  if (!open) return null;
  if (kind === "book") return <BookDoneSheet open title={reading?.finishedTitle ?? ""} onClose={close} />;
  if (kind === "reading") return <ReadingDoneSheet open pages={reading?.pages ?? 0} onClose={close} />;
  const { title, body, asset } = COPY[kind];
  return (
    <CelebrationSheet open title={title} asset={asset} onClose={close}>
      <Txt color="muted">{kind === "water" ? waterGoalBody(latest.current.rows.find(isWaterHabit)?.target) : body}</Txt>
    </CelebrationSheet>
  );
}

/** The account's very first check-in, once per phone. Mounted before the watcher, so it holds the other sheets. */
export function FirstCheckinCelebration({ totalCheckins, todayCheckins }: { totalCheckins: number | null; todayCheckins: number }) {
  const [open, setOpen] = useState(false);
  const release = useRef<(() => void) | null>(null);
  useEffect(() => {
    if (!shouldCelebrateFirstCheckin({ totalCheckins, todayCheckins, seen: readFlag(FIRST_CHECKIN_KEY) })) return;
    writeFlag(FIRST_CHECKIN_KEY);
    release.current = holdCelebrations();
    setOpen(true);
  }, [totalCheckins, todayCheckins]);
  const close = useCallback(() => {
    setOpen(false);
    release.current?.();
    release.current = null;
  }, []);
  useEffect(() => () => release.current?.(), []);
  return (
    <CelebrationSheet open={open} title="¡Primer check-in!" asset="jump" onClose={close}>
      <Txt color="muted">Mañana vuelve para empezar tu racha.</Txt>
    </CelebrationSheet>
  );
}
