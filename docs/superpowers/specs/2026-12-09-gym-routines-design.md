# Gym routines — design

## Intent
Testers asked to define their own gym routines and say which one they did. Today every workout is built exercise by exercise, or with "Repetir último", which matches by day types. A routine saves that work. The user delegated every product decision ("hazlo tú"); the calls below are the controller's.

## Decisions
- A **routine** is a name (1–40 chars, unique per user, case-insensitive) plus an ordered list of 1–20 exercises. Exercises come from the shared catalog or the user's own active ones, and an exercise appears at most once per routine.
- Each user has a **maximum of 10 routines**. Creating the 11th raises `routine_limit`, enforced in the DB.
- In the workout logger (`WorkoutLogger.tsx`), when the workout is empty, an **"Elegir rutina"** button sits next to "Repetir último". It opens a sheet listing the user's routines. Picking one fills the logger with the routine's exercises in order. For each exercise, the sets (reps and kg) come from the user's most recent session that included it, looked up in the `history` the page already loads (the last 40 sessions). With no history, the exercise gets one empty set, the same as when it is added by hand. Everything stays editable before saving.
- The workout **records which routine was done**. `workout_sessions.routine_id` is a nullable FK with `on delete set null`, and `save_workout` gains `p_routine_id uuid default null`. The rest of its current behavior stays the same. Clearing all exercises or picking another routine updates the pick. The day log detail shows "Rutina: <name>" when it is set.
- **Creating routines** works two ways:
  1. **"Guardar como rutina"** in the logger, when it has at least one exercise. It asks for a name.
  2. **Managing routines** at `/habitos/rutinas`, linked from the picker sheet as "Administrar rutinas". There the user creates, renames, edits the exercise list (add with the existing `ExercisePicker`, remove, move up or down) and deletes.
- Deleting a routine never deletes past workouts. Their `routine_id` becomes null.

## Non-goals
Sharing routines with friends. Target sets or reps stored inside the routine (the last session supplies them). Scheduling routines on weekdays. Picking a routine during the photo check-in itself.

## Data
- `workout_routines`:
  - `id uuid pk`, `user_id uuid fk profiles on delete cascade`
  - `name text check 1..40 after btrim`
  - `created_at`, `updated_at`
  - unique `(user_id, lower(name))`
- `workout_routine_exercises`:
  - `routine_id fk on delete cascade`, `user_id`, `exercise_id fk exercises`
  - `position smallint`
  - pk `(routine_id, position)`, unique `(routine_id, exercise_id)`
- RLS lets the owner select both tables. There are no direct writes.
- RPCs (security definer, `search_path = ''`, authenticated only):
  - `save_routine(p_id uuid, p_name text, p_exercise_ids uuid[]) returns uuid`. A null `p_id` means create. It replaces the exercise list atomically and checks every exercise is visible (catalog or own and active). Errors: `routine_limit`, `routine_name_taken`, `exercise_not_found`, `too_many_exercises`, `routine_empty`.
  - `delete_routine(p_id uuid)`.
- Delete-account flow: account deletion is a SOFT delete (profile scrubbed, auth user banned), so FK cascades never fire. `src/lib/delete-account-deps.ts` must explicitly delete the user's `workout_routines` (exercises rows cascade from it), with a test in `tests/unit/delete-account-deps.test.ts`.

## Constraints
- UI copy is Latin American Spanish with tú. Use the existing logger, picker and sheet components and patterns. Error copy goes through `workout-copy.ts`.
- Strict TDD: pgTAP for the DB and Vitest for the domain and actions. Never run `next build`.
- Regenerate `database.types.ts` locally.

## Approaches considered
- **A. Server tables + RPCs (chosen).** Works across devices and is capped in the DB, like `exercises`.
- B. Store routines in local storage. Rejected: they would be lost on reinstall, with no cap and no cross-device sync.
- C. Derive "routines" from day types. Rejected: day types are only a tag, and the user wants named routines.
