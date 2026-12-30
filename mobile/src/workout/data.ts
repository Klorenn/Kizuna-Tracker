import type { ExerciseOption } from "@/components/logs/workout-view";
import type { DayType, MuscleGroup, WorkoutDraft } from "@/domain/logs";
import { routinesFromRows, type Routine } from "@/domain/routines";
import type { LocalDate } from "@/domain/types";
import { read, readRows } from "@/lib/read";
import { exercisesFromRows } from "@/lib/workout-form";
import type { Client } from "../data/use-saved";
import type { SavedGym } from "./GymVenue";

const HISTORY_SESSIONS = 40;

async function loadExercises(client: Client): Promise<ExerciseOption[]> {
  return readRows(await client.from("exercises").select("id,user_id,name,muscle_group,archived_at").order("name")).map((e) => ({
    id: e.id,
    name: e.name,
    group: e.muscle_group as MuscleGroup,
    own: e.user_id !== null,
    archived: e.archived_at !== null,
  }));
}

async function loadRoutineList(client: Client): Promise<Routine[]> {
  return routinesFromRows(readRows(await client.from("workout_routines").select("id,name,workout_routine_exercises(exercise_id,position)")));
}

export async function loadRoutines(client: Client): Promise<{ routines: Routine[]; exercises: ExerciseOption[] }> {
  const [routines, exercises] = await Promise.all([loadRoutineList(client), loadExercises(client)]);
  return { routines, exercises };
}

type SetRows = Parameters<typeof exercisesFromRows>[0];
const toDraft = (s: { day_types: string[]; workout_sets: SetRows }): WorkoutDraft => ({ dayTypes: s.day_types as DayType[], exercises: exercisesFromRows(s.workout_sets) });

const HISTORY_COLUMNS = "local_date,day_types,workout_sets(exercise_id,reps,weight_kg,position)";
const toHistory = (rows: { local_date: string; day_types: string[]; workout_sets: SetRows }[]) => rows.map((s) => ({ date: s.local_date as LocalDate, ...toDraft(s) }));

export type WorkoutDay = {
  habitName: string;
  log: {
    /** null: that day has no check-in, so there is nowhere to save */
    checkinId: string | null;
    exercises: ExerciseOption[];
    initial: WorkoutDraft | null;
    history: ({ date: LocalDate } & WorkoutDraft)[];
    gym: SavedGym | null;
    initialVenue: "home" | "gym";
    initialVerified: boolean;
    routines: Routine[];
    initialRoutineId: string | null;
  };
};

/** What does not depend on the day, kept on the phone so today's log opens with no network. */
export type WorkoutKit = { exercises: ExerciseOption[]; routines: Routine[]; gym: SavedGym | null; history: ({ date: LocalDate } & WorkoutDraft)[] };

export async function loadWorkoutKit(client: Client, userId: string): Promise<WorkoutKit> {
  const [exercises, routines, gymRes, historyRes] = await Promise.all([
    loadExercises(client),
    loadRoutineList(client),
    client.from("gym_places").select("name,lat,lng").eq("user_id", userId).maybeSingle(),
    client.from("workout_sessions").select(HISTORY_COLUMNS).eq("user_id", userId).order("local_date", { ascending: false }).limit(HISTORY_SESSIONS),
  ]);
  return { exercises, routines, gym: read(gymRes), history: toHistory(readRows(historyRes)) };
}

/** The workout of one habit on one day. Null for someone else's, archived or other habits. */
export async function loadWorkoutDay(client: Client, userId: string, habitId: string, date: LocalDate): Promise<WorkoutDay | null> {
  const [habitRes, checkinRes] = await Promise.all([
    client.from("habits").select("name").eq("id", habitId).eq("user_id", userId).eq("log_type", "workout").is("archived_at", null).maybeSingle(),
    client.from("checkins").select("id").eq("habit_id", habitId).eq("user_id", userId).eq("local_date", date).is("rejected_at", null).maybeSingle(),
  ]);
  const habit = read(habitRes);
  const checkin = read(checkinRes);
  if (!habit) return null;
  const [exercises, routines, currentRes, gymRes, historyRes] = await Promise.all([
    loadExercises(client),
    loadRoutineList(client),
    checkin
      ? client.from("workout_sessions").select("day_types,venue,at_gym,routine_id,workout_sets(exercise_id,reps,weight_kg,position)").eq("checkin_id", checkin.id).maybeSingle()
      : { data: null, error: null },
    client.from("gym_places").select("name,lat,lng").eq("user_id", userId).maybeSingle(),
    client
      .from("workout_sessions")
      .select(HISTORY_COLUMNS)
      .eq("user_id", userId)
      .lt("local_date", date)
      .order("local_date", { ascending: false })
      .limit(HISTORY_SESSIONS),
  ]);
  // a failed read must not open an empty logger: saving would replace the stored workout
  const current = read(currentRes);
  return {
    habitName: habit.name,
    log: {
      checkinId: checkin?.id ?? null,
      exercises,
      initial: current ? toDraft(current) : null,
      history: toHistory(readRows(historyRes)),
      gym: read(gymRes),
      initialVenue: current?.venue === "gym" ? "gym" : "home",
      initialVerified: current?.at_gym === true,
      routines,
      initialRoutineId: current?.routine_id ?? null,
    },
  };
}
