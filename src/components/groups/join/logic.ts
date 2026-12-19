import type { GroupActions, GroupRetoHabitChoice } from "@/lib/groups-contract";

export const JOIN_ERRORS = {
  habit: "Elige uno de tus hábitos.",
  generic: "No pudimos unirte al grupo. Inténtalo de nuevo.",
} as const;

function missingHabitChoice(links: GroupRetoHabitChoice[]): boolean {
  if (!Array.isArray(links) || links.length === 0) return true;
  return links.some((l) => !l || l.habit.kind === "habit" && !l.habit.habitId);
}

/** The join submit with the double-submit guard (same contract as `runCreate`). */
export async function runJoin({
  guard,
  code,
  links,
  join,
  onJoined,
}: {
  guard: { current: boolean };
  code: string;
  links: GroupRetoHabitChoice[];
  join: GroupActions["join"];
  onJoined: (id: string) => void;
}): Promise<{ ok: true; id: string } | { ok: false; error: string } | null> {
  if (guard.current) return null;
  if (missingHabitChoice(links)) return { ok: false, error: JOIN_ERRORS.habit };
  guard.current = true;
  const r = await submitJoin(code, links, join);
  if (r.ok) onJoined(r.id);
  else guard.current = false;
  return r;
}

/** Calls `join`. Never throws: a failed call is an error message. */
export async function submitJoin(
  code: string,
  links: GroupRetoHabitChoice[],
  join: GroupActions["join"],
): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  if (missingHabitChoice(links)) return { ok: false, error: JOIN_ERRORS.habit };
  try {
    const r = await join(code, links);
    return r.ok ? { ok: true, id: r.data.id } : { ok: false, error: r.error };
  } catch {
    return { ok: false, error: JOIN_ERRORS.generic };
  }
}
