# Habit Start Date Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** When creating a habit, the owner can pick a future day on which it starts; until then it does not appear in Hoy, count for streaks, debts or summaries, or send reminders.

**Architecture:** A habit with a future start is stored *archived* with a new `habits.starts_on` date ("scheduled"). Every existing reader already hides archived habits, so no reader changes. On the start day `activate_due_habits()` un-archives it, clears `starts_on` and moves `created_at` to local midnight of the start day, so every "since creation" floor (streak freezes, weekly summary) begins there. Activation runs from the 15-minute reminders cron and from Hoy when the owner opens the app first.

**Tech Stack:** Next.js 15 server actions, Supabase Postgres (plpgsql, pgTAP), vitest.

**Spec:** No separate spec. Decided in conversation on 2026-12-14 from tester feedback (@vindmester: "Agrega que puedas elegir cuando comienza el hábito"): future start only; backdating is out of scope.

## Global Constraints

- Future only: `starts_on` must be after the owner's local today and at most 365 days ahead. Empty = starts today (current behaviour).
- Only a habit without history can be scheduled (new, or already scheduled). A live habit with check-ins is never hidden by this feature.
- `starts_on` is not client-writable: only `schedule_habit` and `activate_due_habits` write it.
- Invariant (check constraint): `starts_on is null or archived_at is not null`.
- UI copy in Spanish, no em dashes; code and comments in English.
- No local Supabase CLI/Docker on this machine: SQL and pgTAP are written but must be run with `supabase test db` before deploy.

## Review Focus

- A scheduled habit must not show under Ajustes > Archivados (it is archived in storage only). Task 4.
- Activation failing for one habit (a guard raising) must not block the others, and Hoy must not redirect in a loop. Tasks 1, 4.
- Owner changes time zone between scheduling and the start day: "due" is evaluated in the current zone at activation. Task 1 (pgTAP).
- Editing a scheduled habit: clearing the date starts it today; a new date reschedules; a past date is refused. Tasks 1, 3.
- Create fails halfway (habit inserted, scheduling refused): the habit is deleted, never left live. Task 3.

---

### Task 1: Database

**Files:**
- Create: `supabase/migrations/20261214120000_habit_start_date.sql`
- Create: `supabase/tests/habit_start_date.test.sql`
- Modify: `src/lib/supabase/database.types.ts` (habits Row/Insert/Update `starts_on`; Functions `schedule_habit`, `activate_due_habits`)

**Interfaces (Produces):**
- `habits.starts_on date null`, constraint `habits_scheduled_is_archived`.
- `schedule_habit(p_habit uuid, p_starts_on date) returns void` (authenticated). Null date on a scheduled habit: start now (`archived_at = null`, `starts_on = null`, `created_at = now()`); null on a live habit: no-op. Errors: `not_authenticated`, `habit_not_found`, `invalid_start_date`, `habit_already_started` (live or user-archived habit with check-ins, or user-archived).
- `activate_due_habits() returns integer` (authenticated: own habits; service_role: everyone). Per-row exception block; returns how many were activated.

- [x] Write the migration and the pgTAP file (column, privileges, each error, schedule, reschedule, cancel, activation by zone, created_at moved, not-due untouched, caller scope). **Written, not run: no local database on this machine.**
- [x] Update `database.types.ts` by hand; `pnpm typecheck`.

### Task 2: Domain

**Files:**
- Create: `src/domain/habit-start.ts`, `tests/domain/habit-start.test.ts`
- Modify: `src/domain/presets.ts` (`HabitDraft.startsOn?: string | null`), `src/lib/tracking-copy.ts` (two error codes)

**Interfaces (Produces):**
- `MAX_START_DAYS = 365`
- `startBounds(today: LocalDate): { min: LocalDate; max: LocalDate }` (tomorrow, today + 365)
- `startsOnError(startsOn: string | null | undefined, today: LocalDate): string | null`
- `startLabel(startsOn: LocalDate, today: LocalDate): string` ("Empieza mañana", "Empieza el lun 21 dic")

- [x] Failing tests, implement, pass.

### Task 3: Create and edit

**Files:**
- Modify: `src/app/(app)/habitos/actions.ts` (`createHabit`, `updateHabit`, `ownHabit` selects `starts_on`)
- Create: `src/components/StartDateField.tsx`
- Modify: `src/components/HabitForm.tsx` (props `today`, `scheduled`), `src/app/(app)/habitos/nuevo/page.tsx`, `src/app/(app)/habitos/[id]/editar/page.tsx`

- [x] `createHabit`: validate with `startsOnError`; after the inserts, `schedule_habit` when `draft.startsOn`; on failure delete the habit and return the copy.
- [x] `updateHabit`: only when the stored habit is scheduled and `draft.startsOn !== undefined`, call `schedule_habit(id, draft.startsOn)` after the update.
- [x] Form: the field shows on create and when editing a scheduled habit; after saving a scheduled habit go to `/`.
- [x] Edit page loads scheduled habits too, back link to `/`, and offers delete.

### Task 4: Hoy, archived list, cron

**Files:**
- Create: `src/components/ScheduledHabits.tsx`
- Modify: `src/app/(app)/page.tsx`, `src/app/(app)/habitos/archivados/page.tsx`, `src/app/api/cron/reminders/route.ts`

- [x] Hoy reads scheduled habits in the same `Promise.all`; if any is due, call `activate_due_habits` and redirect to `/` only when it returns > 0; otherwise render "Programados" rows linking to the edit page.
- [x] Archivados filters `starts_on is null`.
- [x] Cron calls `activate_due_habits` first; a failure is logged and never fails the cron.
- [x] `pnpm typecheck && pnpm lint && pnpm test`.
