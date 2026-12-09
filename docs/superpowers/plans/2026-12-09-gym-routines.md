# Gym Routines Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Users save named gym routines (ordered exercises), fill the workout logger from one with their last sets, and the saved workout records which routine was done.

**Architecture:** Two new tables, `workout_routines` and `workout_routine_exercises`, are read through owner-only RLS and written only through the security-definer RPCs `save_routine` and `delete_routine`, which enforce the 10-routine cap under an advisory lock. `workout_sessions.routine_id` (nullable, `on delete set null`) is set by `save_workout`, recreated with `p_routine_id`. Pure logic (validation, row grouping, reorder, prefill from history) lives in `src/domain/routines.ts` and `src/lib/workout-form.ts`. Server actions live in `src/app/(app)/registros/routine-actions.ts`. The UI adds a routine picker and "Guardar como rutina" to `WorkoutLogger`, a management page at `/habitos/rutinas`, and "Rutina: <name>" in `DayLogDetail`.

**Tech Stack:** Next.js 15 App Router, Supabase (Postgres, RLS, pgTAP), Vitest (node env, `renderToStaticMarkup` for markup checks).

**Spec:** `docs/superpowers/specs/2026-12-09-gym-routines-design.md`

## Global Constraints
- Branch `feat/gym-routines` (from `main`). Do not push until Task 7.
- UI copy is Latin American Spanish with tú, never voseo.
- Routine name: trimmed, 1–40 chars, unique per user case-insensitively. Exercises: 1–20 (`MAX_EXERCISES`), no repeats, each one from the catalog (`user_id is null`) or the caller's own with `archived_at is null`.
- At most 10 routines per user (`MAX_ROUTINES = 10`). The 11th create raises `routine_limit`.
- DB error codes: `routine_limit`, `routine_name_taken`, `routine_empty`, `too_many_exercises`, `exercise_not_found`, `routine_duplicate_exercise`, `routine_not_found`, `not_authenticated`. All are mapped in `src/lib/workout-copy.ts`.
- `save_workout` keeps every current behavior, check and grant. Its new argument is last: `p_routine_id uuid default null`.
- Prefill rule: for each routine exercise, in routine order, use the sets of the most recent `history` session that contains it, else one empty set `nextSet([])` = `{reps:'', kg:''}` (what `ExercisePicker.onPick` adds today).
- Account deletion is soft, so FK cascades never fire. `workout_routines` is deleted explicitly, **before `exercises`** in `DELETE_ORDER`, because `workout_routine_exercises.exercise_id` references the user's own exercises.
- pgTAP: run only this feature's file, plus `detailed_logs.test.sql` as a regression check (other files have pre-existing unrelated failures). Never run `next build`. Never commit `.cursor/`, `.playwright-mcp/`, `.pnpm-store/` or `loot-ceremony/`. Use conventional commits with no AI attribution.

## Review Focus
1. Editing an already-saved workout without touching the routine, from the web or from the native app (which never sends `p_routine_id`), does not erase its routine. Pinned in Task 1 (pgTAP "null keeps the routine") and Task 4 (initial routine id is passed back).
2. The 11th routine, and two concurrent creates at 10, both end in `routine_limit` and never 11 rows. Pinned in Task 1 (advisory lock and the 11th `throws_ok`).
3. A user passes another user's routine id to `save_workout`, `save_routine` or `delete_routine`, and gets `routine_not_found` with no change. Pinned in Task 1.
4. Account deletion fails on an FK violation when the user has a routine with own exercises. Pinned in Task 3 (`DELETE_ORDER` has `workout_routines` before `exercises`).
5. The prefill picks an older session's sets over the newest one, or it drops the routine order. Pinned in Task 2 (`prefillFromRoutine` with out-of-order history).

---

### Task 1: Database: routines, RPCs, `save_workout` with routine

**Files:**
- Create: `supabase/migrations/20261209210000_gym_routines.sql`
- Test: `supabase/tests/gym_routines.test.sql` (pgTAP; fixtures like `supabase/tests/detailed_logs.test.sql`: auth users, profiles, a workout habit and check-ins, `tests.ex('squat')` style catalog lookups)
- Modify (generated): `src/lib/supabase/database.types.ts`

**Interfaces:**
- Produces:
  - `public.workout_routines(id uuid pk default gen_random_uuid(), user_id uuid not null references profiles on delete cascade, name text not null check (char_length(btrim(name)) between 1 and 40), created_at, updated_at)`, with a unique index on `(user_id, lower(name))`.
  - `public.workout_routine_exercises(routine_id uuid references workout_routines on delete cascade, user_id uuid not null, exercise_id uuid not null references exercises, position smallint not null check (position between 0 and 19))`, pk `(routine_id, position)`, unique `(routine_id, exercise_id)`, index on `exercise_id`.
  - `public.workout_sessions.routine_id uuid references workout_routines on delete set null`, with an index.
  - `public.save_routine(p_id uuid, p_name text, p_exercise_ids uuid[]) returns uuid`
  - `public.delete_routine(p_id uuid) returns void`
  - `public.save_workout(p_checkin_id uuid, p_day_types text[], p_sets jsonb, p_venue text default null, p_lat double precision default null, p_lng double precision default null, p_routine_id uuid default null) returns uuid`

- [ ] **Step 1: Write the failing pgTAP test.** It asserts:
  - RLS is enabled on both tables. `authenticated` has SELECT and no INSERT, UPDATE or DELETE on either. `anon` has no EXECUTE on `save_routine(uuid,text,uuid[])`, `delete_routine(uuid)` or the 7-arg `save_workout`.
  - As user 1: `save_routine(null, '  Pierna A  ', array[squat, deadlift])` returns an id. The stored name is `'Pierna A'`, and the positions are `0 → squat`, `1 → deadlift`.
  - Updating with `save_routine(<id>, 'Pierna A', array[deadlift])` leaves exactly 1 exercise row, and the routine count stays 1.
  - Each of these throws: `save_routine(null, 'pierna a', …)` → `routine_name_taken`; `'{}'` → `routine_empty`; 21 catalog ids → `too_many_exercises`; `array[squat, squat]` → `routine_duplicate_exercise`; user 2's own exercise → `exercise_not_found`; user 1's archived own exercise → `exercise_not_found`.
  - 9 more creates succeed (10 in total), and the 11th `throws_ok(..., 'routine_limit')`. Renaming an existing one at 10 still works.
  - As user 2: `select count(*)` on both tables returns 0. `save_routine(<user1 id>, 'X', …)` and `delete_routine(<user1 id>)` throw `routine_not_found`.
  - `save_workout(c, '{legs}', <sets>, null, null, null, <user1 routine>)` sets `routine_id`. Saving again with 3 args (`p_routine_id` null) and non-empty sets **keeps** it. Saving with `'[]'` sets clears it to null. A user-2 routine id throws `routine_not_found`.
  - `delete_routine(<id>)` removes the routine and its exercise rows, and the session that used it now has `routine_id is null` (the session row survives).
- [ ] **Step 2: Run** `supabase test db supabase/tests/gym_routines.test.sql` (with the local stack running). Expected: FAIL, because `workout_routines` does not exist.
- [ ] **Step 3: Write the migration.**
  - Create the tables, indexes and `workout_sessions.routine_id` as above. Revoke all on both tables from `public, anon, authenticated`. Grant select to authenticated and all to service_role. Policies are `…_read_own` on `user_id = (select auth.uid())`.
  - `save_routine` is `security definer set search_path = ''`. It raises `not_authenticated` like `save_workout` does (uid null, or profile `deleted_at` not null), then calls `perform pg_advisory_xact_lock(hashtext(v_uid::text))` (as in `20261209200000_feedback.sql`). Check order:
    1. `routine_not_found` when `p_id` is not null and is not the caller's.
    2. `routine_empty` when `coalesce(cardinality(p_exercise_ids), 0) = 0`.
    3. `too_many_exercises` when there are more than 20.
    4. `routine_duplicate_exercise` when the count of distinct ids is lower than the cardinality.
    5. `exercise_not_found` when any id is not catalog, or own with `archived_at is null`.
    6. `routine_name_taken` when another of the caller's routines has `lower(name) = lower(btrim(p_name))`.
    7. `routine_limit` when `p_id` is null and the caller already has 10 or more.
  - It then inserts or updates (`name = btrim(p_name)`, `updated_at = now()`), deletes the exercise rows, and inserts `unnest(p_exercise_ids) with ordinality` at `position = ordinality - 1`. It returns the id.
  - `delete_routine` checks auth the same way, deletes `where id = p_id and user_id = v_uid`, and raises `routine_not_found` when no row matched.
  - `drop function public.save_workout(uuid, text[], jsonb, text, double precision, double precision);` then recreate it with the body of `20261207184600_gym_check.sql` copied verbatim, plus the following:
    - After the auth check: when `p_routine_id` is not null and is not the caller's, raise `routine_not_found`.
    - Insert `routine_id = p_routine_id`.
    - On conflict, set `routine_id = case when p_routine_id is null and jsonb_array_length(p_sets) > 0 then s.routine_id else excluded.routine_id end`.
  - Revoke execute on all three functions from `public, anon`, and grant it to `authenticated`.
- [ ] **Step 4: Run** `supabase migration up`, then `supabase test db supabase/tests/gym_routines.test.sql`. Expected: PASS. Then run `supabase test db supabase/tests/detailed_logs.test.sql`. Expected: no new failures compared with `main`.
- [ ] **Step 5: Regenerate types** with `supabase gen types typescript --local > src/lib/supabase/database.types.ts`. Check that the diff only adds the two tables, `workout_sessions.routine_id`, the two RPCs and the `p_routine_id?` arg.
- [ ] **Step 6: Commit** with `feat(workouts): add routines tables and rpcs`.

### Task 2: Pure routine logic, prefill and copy

**Files:**
- Create: `src/domain/routines.ts`
- Modify: `src/lib/workout-form.ts`, `src/lib/workout-copy.ts`
- Test: `tests/unit/routines.test.ts` (new), `tests/unit/workout-form.test.ts`, `tests/unit/log-copy.test.ts`

**Interfaces:**
- Consumes: `MAX_EXERCISES`, `WorkoutDraft` and `LocalDate` from `@/domain/logs`; `nextSet`, `kgField` and `ExerciseFields` from `workout-form.ts`.
- Produces:
  - In `src/domain/routines.ts`:
    - `MAX_ROUTINES = 10` and `ROUTINE_NAME_MAX = 40`.
    - `type Routine = { id: string; name: string; exerciseIds: string[] }`
    - `validateRoutine(name: string, exerciseIds: string[]): {ok:true; name:string} | {ok:false; error:string}`
    - `routinesFromRows(rows: {id:string; name:string; workout_routine_exercises: {exercise_id:string; position:number}[]}[]): Routine[]`, which sorts the exercises by position and the routines by name with `localeCompare(…, 'es')`.
    - `moveItem<T>(list: readonly T[], index: number, dir: -1 | 1): T[]`, which returns a copy and is a no-op at the edges.
  - In `src/lib/workout-form.ts`: `prefillFromRoutine(exerciseIds: string[], history: ({date: LocalDate} & WorkoutDraft)[], activeIds: ReadonlySet<string>): ExerciseFields[]`
  - In `src/lib/workout-copy.ts`: `ROUTINE_ERRORS: Record<string,string>` and `routineMessageFor(error: DbError): string`. Map `routine_not_found` into `WORKOUT_ERRORS` too, because `save_workout` can raise it.

- [ ] **Step 1: Write the failing tests.**
  - `validateRoutine('  Pierna A ', ['a'])` returns `{ok:true, name:'Pierna A'}`.
  - `validateRoutine('   ', ['a'])` returns the error `'Ponle un nombre a la rutina.'`.
  - A name of 41 chars returns `'El nombre puede tener hasta 40 caracteres.'`.
  - `[]` returns `'Agrega al menos un ejercicio.'`.
  - 21 ids return `'Una rutina puede tener hasta 20 ejercicios.'`.
  - `['a','a']` returns `'Ese ejercicio ya está en la rutina.'`.
  - `routinesFromRows` with positions `[1:'b', 0:'a']` gives `exerciseIds ['a','b']`, and routines named `'Torso'` and `'Pierna'` come back in the order `['Pierna','Torso']`.
  - `moveItem(['a','b','c'], 2, -1)` returns `['a','c','b']`. `moveItem(['a','b'], 0, -1)` returns `['a','b']`, and the input is not mutated.
  - `prefillFromRoutine(['sq','bp','new'], history, new Set(['sq','bp','new']))`, where history (deliberately unsorted) is `[{date:'2026-12-01', exercises:[sq 5×80]}, {date:'2026-12-05', exercises:[sq 5×85, 3×90]}, {date:'2026-12-03', exercises:[bp 8×42.5]}]`, returns:
    - `sq` with sets `[{reps:'5',kg:'85'},{reps:'3',kg:'90'}]`;
    - `bp` with `[{reps:'8',kg:'42,5'}]`;
    - `new` with `[{reps:'',kg:''}]`.
  - With `activeIds` missing `'bp'`, the result has no `bp` entry and the order stays `['sq','new']`.
  - `routineMessageFor({message:'… routine_limit …'})` returns `'Puedes tener hasta 10 rutinas. Borra alguna para crear otra.'`.
  - `routine_name_taken` returns `'Ya tienes una rutina con ese nombre.'`.
  - `routine_not_found` returns `'No encontramos esa rutina.'`.
  - `exercise_not_found` returns `'No encontramos ese ejercicio.'`.
  - An unknown message returns `'No pudimos guardar la rutina. Inténtalo de nuevo.'`.
  - `workoutMessageFor({message:'routine_not_found'})` returns `'No encontramos esa rutina.'`.
- [ ] **Step 2: Run** `pnpm vitest run tests/unit/routines.test.ts tests/unit/workout-form.test.ts tests/unit/log-copy.test.ts`. Expected: FAIL, because the module and the exports are missing.
- [ ] **Step 3: Implement.** For `prefillFromRoutine`:
  - Sort a copy of the history by date, newest first.
  - For each active id, in order, take the first session's matching exercise and map its sets with `String(reps)` and `kgField(kg)`. When there is none, use `[nextSet([])]`.
  - Cap each exercise at `MAX_SETS_PER_EXERCISE`.

  In `routineMessageFor`, map `23505` to `routine_name_taken` copy (as a backstop for the unique index).
- [ ] **Step 4: Run the same command.** Expected: PASS.
- [ ] **Step 5: Commit** with `feat(workouts): add routine validation and prefill`.

### Task 3: Server actions, `saveWorkout` routine id, account deletion

**Files:**
- Create: `src/app/(app)/registros/routine-actions.ts`
- Modify: `src/app/(app)/registros/workout-actions.ts`, `src/lib/delete-account.ts` (`DeletableTable`, `DELETE_ORDER`), `src/lib/delete-account-deps.ts` (`OWN_ROWS`)
- Test: `tests/unit/routine-actions.test.ts` (new; mock setup copied from `tests/unit/workout-actions.test.ts`), `tests/unit/workout-actions.test.ts`, `tests/unit/delete-account.test.ts`, `tests/unit/delete-account-deps.test.ts`

**Interfaces:**
- Consumes: from Task 2, `validateRoutine` and `routineMessageFor`; from Task 1, the RPCs; `requireUser`.
- Produces:
  - `saveRoutine(input: {id: string | null; name: string; exerciseIds: string[]}): Promise<{ok:true; id:string} | {ok:false; error:string}>`
  - `deleteRoutine(id: string): Promise<{ok:true} | {ok:false; error:string}>`
  - `saveWorkout(checkinId: string, draft: WorkoutDraft, place?: WorkoutPlace, routineId?: string | null)`. It adds `p_routine_id` **only** when `routineId` is a string, so existing call shapes are unchanged.

- [ ] **Step 1: Write the failing tests.**
  - `saveRoutine({id:null, name:'  Pierna ', exerciseIds:['e1','e2']})` calls `rpc('save_routine', {p_id:null, p_name:'Pierna', p_exercise_ids:['e1','e2']})` and returns `{ok:true, id:'r1'}` when the rpc resolves `{data:'r1'}`.
  - An empty name returns `'Ponle un nombre a la rutina.'` and the rpc is not called.
  - An rpc error `routine_limit` returns the limit copy.
  - On ok, `revalidatePath('/habitos/rutinas')` and `revalidatePath('/habitos/[id]/entrenamiento', 'page')` are called.
  - `deleteRoutine('r1')` calls `rpc('delete_routine', {p_id:'r1'})`.
  - `saveWorkout('c1', draft, undefined, 'r1')` includes `p_routine_id:'r1'`. Called with `null` or omitted, there is no `p_routine_id` key; the existing exact-object assertions stay green.
  - `DELETE_ORDER.indexOf('workout_routines')` is lower than `indexOf('exercises')` and greater than `indexOf('workout_sessions')`. Update the exact order list in `delete-account.test.ts`.
  - In `delete-account-deps.test.ts`, the own-rows loop includes `'workout_routines'`, and its delete filter is `[['eq', ['user_id', UID]]]`.
- [ ] **Step 2: Run** `pnpm vitest run tests/unit/routine-actions.test.ts tests/unit/workout-actions.test.ts tests/unit/delete-account.test.ts tests/unit/delete-account-deps.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - Add `'workout_routines'` to `DeletableTable`, to `DELETE_ORDER` right after `'workout_sessions'`, and to `OWN_ROWS`. Exercise rows cascade from the routine.
  - Update the `purgeSocial` and `deleteRows` doc comments.
  - Leave `saveWorkoutRpc` in `logs-rpc.ts` unchanged. The native app does not pick routines, and the "null keeps" rule protects its edits.
- [ ] **Step 4: Run the same command,** then `pnpm tsc --noEmit -p .`. Expected: PASS, and no type errors.
- [ ] **Step 5: Commit** with `feat(workouts): add routine actions and purge routines on account deletion`.

### Task 4: Logger: "Elegir rutina" and "Guardar como rutina"

**Files:**
- Create: `src/components/logs/RoutinePicker.tsx` (client `Sheet` that lists routines, with a link to the management page) and `src/components/logs/SaveRoutineSheet.tsx` (client `Sheet` with a name input)
- Modify: `src/components/logs/WorkoutLogger.tsx`, `src/app/(app)/habitos/[id]/entrenamiento/page.tsx`
- Test: `tests/unit/routine-picker.test.ts` (`renderToStaticMarkup`, as in `tests/unit/day-log-detail.test.ts`)

**Interfaces:**
- Consumes: from Task 2, `Routine`, `routinesFromRows` and `prefillFromRoutine`; from Task 3, `saveRoutine` and `saveWorkout(…, routineId)`.
- Produces:
  - `RoutinePicker({open, routines, exerciseCount, onClose, onPick}: {open:boolean; routines:Routine[]; exerciseCount:(r:Routine)=>number; onClose:()=>void; onPick:(r:Routine)=>void})`
  - `SaveRoutineSheet({open, exerciseIds, onClose, onSaved}: {open:boolean; exerciseIds:string[]; onClose:()=>void; onSaved:(r:Routine)=>void})`
  - New `WorkoutLogger` props: `routines: Routine[]` and `initialRoutineId: string | null`.

- [ ] **Step 1: Write the failing test.**
  - `RoutinePicker` with `open` and two routines renders `'Pierna A'` and `'3 ejercicios'`, plus a link `href="/habitos/rutinas"` with the text `'Administrar rutinas'`.
  - With `routines=[]`, it renders `'Aún no tienes rutinas.'` and still shows the link.
  - If `Sheet` renders nothing when closed or needs the DOM, test the list body as an exported `RoutineList` instead.
- [ ] **Step 2: Run** `pnpm vitest run tests/unit/routine-picker.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - **Page.** Add a fourth parallel read: `supabase.from('workout_routines').select('id,name,workout_routine_exercises(exercise_id,position)')`. Add `routine_id` to the `currentRes` select and to `SessionRow`. Pass `routines={routinesFromRows(...)}` and `initialRoutineId={current?.routine_id ?? null}`.
  - **Logger state.** Add `routineId` (from `initialRoutineId`), `routinePickerOpen` and `saveRoutineOpen`.
  - **Empty workout.** When `fields.exercises.length === 0`, show a secondary `Button` "Elegir rutina" next to "Repetir último" (shown even without day types).
    - On pick: `setFields(f => ({...f, exercises: prefillFromRoutine(r.exerciseIds, history, activeIds)}))` and `setRoutineId(r.id)`. `activeIds` is the set of option ids where `!archived`.
    - If the routine has no active exercises left, show the error `'Esa rutina no tiene ejercicios activos.'`.
  - **Clearing.** Removing the last exercise sets `routineId` to null.
  - **Save.** `save()` passes `routineId` as the 4th argument of `saveWorkout`.
  - **"Guardar como rutina".** A ghost `Button` shown when there is at least one exercise. It opens `SaveRoutineSheet`, which calls `saveRoutine({id:null, name, exerciseIds})`. On ok:
    - append the routine to the local `routines` state;
    - `setRoutineId(id)`;
    - show the toast `'Rutina guardada'`.
  - **Errors.** Show them inline through `routineMessageFor`.
  - **Picker sheet.** Each row shows the name and `'{n} ejercicio(s)'`. The footer is a `Link` with the text "Administrar rutinas".
- [ ] **Step 4: Run** `pnpm vitest run tests/unit/routine-picker.test.ts` and `pnpm tsc --noEmit -p .`. Expected: PASS. Then check manually on `pnpm dev`:
  1. Pick a routine and check that its sets come from the last session.
  2. Save and confirm `routine_id` is set.
  3. Reopen and save again; the routine is kept.
- [ ] **Step 5: Commit** with `feat(workouts): pick a routine and save the workout as a routine`.

### Task 5: Management page `/habitos/rutinas`

**Files:**
- Create: `src/app/(app)/habitos/rutinas/page.tsx` (server; same shell as `src/app/(app)/habitos/archivados`) and `src/components/logs/RoutineManager.tsx` (client)
- Modify: none outside these (the static `rutinas` segment takes precedence over `[id]`)

**Interfaces:**
- Consumes: from Task 2, `routinesFromRows`, `moveItem`, `validateRoutine` and `MAX_ROUTINES`; from Task 3, `saveRoutine` and `deleteRoutine`; `ExercisePicker` and `ExerciseOption`; `Sheet` and `Button`.
- Produces: `RoutineManager({routines, exercises}: {routines: Routine[]; exercises: ExerciseOption[]})`

- [ ] **Step 1: Write the failing test.** In `tests/unit/routines.test.ts`, add a check for an editor reducer kept pure in `src/domain/routines.ts`:
  - `editRoutineDraft(draft, {type:'add', id:'c'})` appends `'c'` and ignores duplicates;
  - `{type:'remove', index:0}` removes it;
  - `{type:'move', index:1, dir:-1}` delegates to `moveItem`;
  - the draft type is `{name: string; exerciseIds: string[]}`.
- [ ] **Step 2: Run** `pnpm vitest run tests/unit/routines.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - **Page.** Requires a user (redirect like the entrenamiento page) and loads routines plus exercises (the same select as entrenamiento). It renders `TopBar backHref="/habitos"`, the title "Rutinas", and `RoutineManager`.
  - **List.** `RoutineManager` lists the routines (name and exercise count). It has "Nueva rutina" (disabled at `MAX_ROUTINES`, with the hint `'Puedes tener hasta 10 rutinas.'`) and opens an editor `Sheet` per routine.
  - **Editor.** It contains:
    - a name input (`maxLength={40}`);
    - an ordered exercise list with "Subir", "Bajar" and "Quitar" `IconButton`s (aria-labels `Subir <name>` and so on);
    - "Agregar ejercicio", which opens `ExercisePicker` with `usedIds`;
    - "Guardar", which calls `saveRoutine` and on error shows `routineMessageFor` inline;
    - "Borrar rutina", which opens a confirm `Sheet` "¿Borrar esta rutina? Tus entrenamientos pasados no se borran." and calls `deleteRoutine`.
  - **Refresh.** Call `router.refresh()` after a save or delete.
- [ ] **Step 4: Run** `pnpm vitest run tests/unit/routines.test.ts` and `pnpm tsc --noEmit -p .`. Expected: PASS. Manual check on `pnpm dev`:
  1. Create a routine.
  2. Rename it.
  3. Reorder it and save. The new order shows in the logger picker.
  4. Delete it. Past workouts still show their sets.
- [ ] **Step 5: Commit** with `feat(workouts): add routines management page`.

### Task 6: Day detail shows the routine

**Files:**
- Modify: `src/lib/logs-data.ts` (`SessionRow`, the `kinds.workout` sessions select near line 825, `toDayLogs`, the `DayLog` workout variant), `src/components/logs/DayLogDetail.tsx`
- Test: `tests/unit/logs-data.test.ts`, `tests/unit/day-log-detail.test.ts`

**Interfaces:**
- Produces:
  - In the `DayLog` workout variant: `routineName: string | null`.
  - In `SessionRow`: optional `workout_routines?: {name: string} | null`.
  - The day-range select becomes `id,checkin_id,local_date,day_types,workout_routines(name)`. Leave `loadWorkoutData` unchanged.

- [ ] **Step 1: Write the failing tests.**
  - In `logs-data.test.ts`, `toDayLogs` with a session carrying `workout_routines:{name:'Pierna A'}` yields `routineName:'Pierna A'`. Update the existing workout expectation to include `routineName: null`.
  - In `day-log-detail.test.ts`, render a workout log with `routineName:'Pierna A'` and expect `'Rutina: Pierna A'`. With `null`, it must not contain `'Rutina:'`.
- [ ] **Step 2: Run** `pnpm vitest run tests/unit/logs-data.test.ts tests/unit/day-log-detail.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.** Map `s.workout_routines?.name ?? null`. In `DayLogDetail`, render `<p className="text-small text-muted">Rutina: {name}</p>` under the day-type subtitle when it is set.
- [ ] **Step 4: Run the same command,** then `pnpm vitest run` and `pnpm tsc --noEmit -p .`. Expected: all PASS.
- [ ] **Step 5: Commit** with `feat(workouts): show the routine in the day detail`.

### Task 7: Ship (requires the user's OK before starting)

- [ ] Ask the user for an explicit go-ahead. Do nothing below without it.
- [ ] Apply `20261209210000_gym_routines.sql` to production (`xhjgybtyfkfixkrzlfmx`) by pasting it into the Supabase dashboard SQL Editor (the MCP has no permission). Verify that `select count(*) from public.workout_routines` returns 0, and that `select pg_get_function_identity_arguments('public.save_workout'::regproc)` ends with `p_routine_id uuid`.
- [ ] Push `feat/gym-routines` (or merge to `main` as the user prefers). When the deploy is live, check while signed in that `/habitos/rutinas` renders and that a workout saved from a routine shows "Rutina: …" in the day detail.
