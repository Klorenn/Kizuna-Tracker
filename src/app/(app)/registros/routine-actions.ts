"use server";

import { revalidatePath } from "next/cache";
import { validateRoutine } from "@/domain/routines";
import { requireUser } from "@/lib/require-user";
import { routineMessageFor } from "@/lib/workout-copy";

function refresh() {
  revalidatePath("/habitos/rutinas");
  revalidatePath("/habitos/[id]/entrenamiento", "page");
  // the day detail (habit calendar, resumen, Hoy) shows the routine name
  revalidatePath("/");
  revalidatePath("/habitos/[id]", "page");
  revalidatePath("/resumen");
}

export async function saveRoutine(input: {
  id: string | null;
  name: string;
  exerciseIds: string[];
}): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  const auth = await requireUser();
  if (!auth.ok) return { ok: false, error: auth.error };
  const valid = validateRoutine(input.name, input.exerciseIds);
  if (!valid.ok) return valid;
  const { data, error } = await auth.supabase.rpc("save_routine", {
    // generated types omit nullability for defaulted args; null means create
    p_id: input.id as string,
    p_name: valid.name,
    p_exercise_ids: input.exerciseIds,
  });
  if (error || !data) return { ok: false, error: routineMessageFor(error ?? {}) };
  refresh();
  return { ok: true, id: data };
}

export async function deleteRoutine(id: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const auth = await requireUser();
  if (!auth.ok) return { ok: false, error: auth.error };
  const { error } = await auth.supabase.rpc("delete_routine", { p_id: id });
  if (error) return { ok: false, error: routineMessageFor(error) };
  refresh();
  return { ok: true };
}
