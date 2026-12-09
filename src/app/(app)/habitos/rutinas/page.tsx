import type { Metadata } from "next";
import { redirect } from "next/navigation";
import type { ExerciseOption } from "@/components/logs/ExercisePicker";
import { RoutineManager } from "@/components/logs/RoutineManager";
import { TopBar } from "@/components/ui/TopBar";
import type { MuscleGroup } from "@/domain/logs";
import { routinesFromRows } from "@/domain/routines";
import { readRows } from "@/lib/read";
import { createServerClient } from "@/lib/supabase/server";
import { getSessionUser } from "@/lib/viewer";

export const metadata: Metadata = { title: "Rutinas" };

export default async function RutinasPage() {
  const user = await getSessionUser();
  if (!user) redirect("/bienvenida");
  const supabase = await createServerClient();
  const [routinesRes, exercisesRes] = await Promise.all([
    supabase.from("workout_routines").select("id,name,workout_routine_exercises(exercise_id,position)"),
    supabase.from("exercises").select("id,user_id,name,muscle_group,archived_at").order("name"),
  ]);
  // a failed read must not look like "no routines": editing would then mislead
  const routines = routinesFromRows(readRows(routinesRes));
  const exercises: ExerciseOption[] = readRows(exercisesRes).map((e) => ({
    id: e.id,
    name: e.name,
    group: e.muscle_group as MuscleGroup,
    own: e.user_id !== null,
    archived: e.archived_at !== null,
  }));

  return (
    <main className="mx-auto flex max-w-md flex-col gap-4 px-5 pb-8 pt-4">
      <TopBar backHref="/habitos" />
      <h1 className="text-display font-semibold text-ink">Rutinas</h1>
      <RoutineManager routines={routines} exercises={exercises} />
    </main>
  );
}
