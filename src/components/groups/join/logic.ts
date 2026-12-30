import type { GroupActions, GroupInvitePreview, GroupRetoEntry, GroupRetoHabitChoice } from "@/lib/groups-contract";

export const JOIN_ERRORS = {
  habit: "Elige uno de tus hábitos.",
  generic: "No pudimos unirte al grupo. Inténtalo de nuevo.",
} as const;

export const CONSENT_LINE = "Los miembros verán tus registros de estos hábitos, y las fotos de los que pidan foto.";

/** The live retos of an invitation; an old group without them shows its commitment. */
export function retosOfPreview(preview: GroupInvitePreview): GroupRetoEntry[] {
  if (preview.retos?.length) return preview.retos;
  return [
    {
      id: "00000000-0000-4000-8000-000000000001",
      kind: "marca",
      name: preview.commitment.name,
      icon: preview.commitment.icon,
      targetPerWeek: preview.commitment.targetPerWeek,
      requiresPhoto: preview.commitment.requiresPhoto,
      sortOrder: 0,
      next: null,
    },
  ];
}

/** Every reto starts as "Crear". */
export function defaultLinks(retos: GroupRetoEntry[]): GroupRetoHabitChoice[] {
  return retos.map((r) => ({ retoId: r.id, habit: { kind: "create" } }));
}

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
