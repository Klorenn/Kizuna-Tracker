import { useEffect, useMemo, useRef, useState } from "react";
import { View } from "react-native";
import { resolveGymSave, type LatLng, type Venue } from "@/domain/gym-place";
import { logSubtitle, MAX_EXERCISES, MAX_SETS_PER_EXERCISE, prefillFromLast, validateWorkoutDraft, type WorkoutDraft } from "@/domain/logs";
import { dropArchived, type Routine } from "@/domain/routines";
import type { LocalDate } from "@/domain/types";
import { draftFromFields, fieldsFromDraft, nextSet, startFromRoutine, type FieldError, type SetFields, type WorkoutFields } from "@/lib/workout-form";
import { useSession } from "../auth/session";
import { QUEUED_COPY, useLogSave, type LogTarget } from "../logs/use-log-save";
import { Button, Card, FieldNote, IconButton, SectionHeader, Sheet, Txt, useBack, useToast } from "../ui";
import { DayTypeChips } from "./DayTypeChips";
import { draftKey, dropDraft, readDraft, writeDraft, type WorkoutInput } from "./draft";
import { ExercisePicker, type ExerciseOption } from "./ExercisePicker";
import { GymVenue, type SavedGym } from "./GymVenue";
import { RoutinePicker } from "./RoutinePicker";
import { SaveRoutineSheet } from "./SaveRoutineSheet";
import { SetRow, type RepsField } from "./SetRow";

/** Lets a closing sheet give the window back before a field of the screen takes the keyboard. */
const FOCUS_MS = 150;

/**
 * The workout of one day: where, day types, exercises with sets (reps x kg), save and delete. `initial` is the saved
 * workout or null; `history` are earlier ones for "Repetir último de ...". What is typed is kept on the phone until it is
 * saved, so leaving the screen loses nothing. Saving confirms with a toast and goes back.
 */
export function WorkoutLogger({ target, date, backHref, exercises: initialOptions, initial, history, gym = null, initialVenue = "home", initialVerified = false, routines: initialRoutines, initialRoutineId }: {
  target: LogTarget;
  date: LocalDate;
  backHref: string;
  exercises: ExerciseOption[];
  initial: WorkoutDraft | null;
  history: ({ date: LocalDate } & WorkoutDraft)[];
  gym?: SavedGym | null;
  initialVenue?: Venue;
  initialVerified?: boolean;
  routines: Routine[];
  initialRoutineId: string | null;
}) {
  const userId = useSession().session?.user.id ?? "";
  const slot = draftKey(target.habitId, target.day);
  const toast = useToast();
  const back = useBack(backHref);
  const base = useRef(JSON.stringify(initial)).current;
  const clean = useRef<WorkoutInput>({
    fields: initial ? fieldsFromDraft(initial) : { dayTypes: [], exercises: [] },
    venue: initialVerified ? "gym" : initialVenue,
    routineId: initialRoutineId,
  }).current;
  const [start] = useState(() => readDraft(userId, slot, base) ?? clean);
  const [fields, setFields] = useState<WorkoutFields>(start.fields);
  const [venue, setVenue] = useState<Venue>(start.venue);
  const [routineId, setRoutineId] = useState(start.routineId);
  const [gymPlace, setGymPlace] = useState<SavedGym | null>(gym);
  const [here, setHere] = useState<LatLng | null>(null);
  const [verified, setVerified] = useState(initialVerified);
  const [options, setOptions] = useState(initialOptions);
  const [routines, setRoutines] = useState(initialRoutines);
  // what the screen read behind its saved copy
  useEffect(() => setOptions(initialOptions), [initialOptions]);
  useEffect(() => setRoutines(initialRoutines), [initialRoutines]);
  useEffect(() => setGymPlace(gym), [gym]);
  const [sheet, setSheet] = useState<"exercise" | "routine" | "saveRoutine" | "delete" | null>(null);
  const close = () => setSheet(null);
  const [errorAt, setErrorAt] = useState<FieldError | null>(null);
  const { run, pending, error, setError } = useLogSave(target);

  const finished = useRef(false);
  useEffect(() => {
    if (finished.current) return;
    const input: WorkoutInput = { fields, venue, routineId };
    if (JSON.stringify(input) === JSON.stringify(clean)) dropDraft(userId, slot);
    else writeDraft(userId, slot, base, input);
  }, [fields, venue, routineId, clean, base, userId, slot]);

  // after adding a set or an exercise, its reps field takes the focus
  const repsRefs = useRef(new Map<string, RepsField>());
  const repsKey = (exerciseId: string, set: number) => `${exerciseId}-${set}`;
  const [focus, setFocus] = useState<{ key: string } | null>(null);
  useEffect(() => {
    if (!focus) return;
    const t = setTimeout(() => repsRefs.current.get(focus.key)?.focus(), FOCUS_MS);
    return () => clearTimeout(t);
  }, [focus]);

  const nameOf = (id: string) => options.find((o) => o.id === id)?.name ?? "Ejercicio";
  const prefill = useMemo(() => (fields.dayTypes.length > 0 ? prefillFromLast(history, fields.dayTypes, date) : null), [history, fields.dayTypes, date]);
  const activeIds = useMemo(() => new Set(options.filter((o) => !o.archived).map((o) => o.id)), [options]);
  const atMaxExercises = fields.exercises.length >= MAX_EXERCISES;
  const empty = fields.exercises.length === 0;

  function pickRoutine(r: Routine) {
    const started = startFromRoutine(r.exerciseIds, history, activeIds);
    close();
    if (!started.ok) return setError(started.error);
    setError(null);
    setFields((f) => ({ ...f, exercises: started.exercises }));
    setRoutineId(r.id);
  }
  function removeExercise(index: number) {
    const exercises = fields.exercises.filter((_, j) => j !== index);
    setErrorAt(null);
    setFields((f) => ({ ...f, exercises }));
    if (exercises.length === 0) setRoutineId(null);
  }
  function patchExercise(index: number, sets: SetFields[]) {
    setErrorAt(null);
    setFields((f) => ({ ...f, exercises: f.exercises.map((e, i) => (i === index ? { ...e, sets } : e)) }));
  }
  function addExercise(id: string) {
    if (!fields.exercises.some((e) => e.exerciseId === id)) setFocus({ key: repsKey(id, 0) });
    setFields((f) => (f.exercises.some((e) => e.exerciseId === id) ? f : { ...f, exercises: [...f.exercises, { exerciseId: id, sets: [nextSet([])] }] }));
    close();
  }

  const leave = (message: string) => (queued: boolean) => {
    finished.current = true;
    dropDraft(userId, slot);
    toast(queued ? QUEUED_COPY : message);
    back();
  };
  function save() {
    setErrorAt(null);
    const parsed = draftFromFields(fields);
    if (!parsed.ok) {
      setErrorAt(parsed.at);
      const ex = fields.exercises[parsed.at.exercise];
      if (ex) setFocus({ key: repsKey(ex.exerciseId, parsed.at.set) });
      return setError(parsed.error);
    }
    const valid = validateWorkoutDraft(parsed.draft);
    if (!valid.ok) return setError(valid.error);
    const place = resolveGymSave({ venue, gym: gymPlace, here, alreadyVerified: verified && here === null });
    if (!place.ok) return setError(place.error);
    void run({ type: "workout", draft: parsed.draft, place: { venue: place.venue, here: place.here }, routineId }, { success: leave("Entrenamiento guardado") });
  }
  async function remove() {
    await run({ type: "clear", what: "workout" }, { success: leave("Registro borrado") });
    close();
  }

  return (
    <View style={{ gap: 24 }}>
      <GymVenue
        gym={gymPlace}
        venue={venue}
        here={here}
        verified={verified}
        onVenue={(next) => { setVenue(next); if (next === "home") setHere(null); }}
        onGym={(next) => { setGymPlace(next); setHere(null); setVerified(false); }}
        onLocated={(point) => { setHere(point); setVerified(false); }}
      />
      <View style={{ gap: 12 }}>
        <SectionHeader label="Tipo de día" />
        <DayTypeChips value={fields.dayTypes} onChange={(dayTypes) => setFields((f) => ({ ...f, dayTypes }))} />
        {empty ? <Button label="Elegir rutina" icon="list-checks" variant="secondary" onPress={() => setSheet("routine")} /> : null}
        {empty && prefill ? (
          <Button
            label={`Repetir último de ${logSubtitle({ kind: "workout", dayTypes: fields.dayTypes, exerciseCount: 0 })}`}
            icon="arrow-counter-clockwise"
            variant="secondary"
            onPress={() => setFields((f) => ({ ...f, exercises: fieldsFromDraft(prefill).exercises }))}
          />
        ) : null}
      </View>

      <View style={{ gap: 16 }}>
        <SectionHeader label="Ejercicios" />
        {empty ? <Txt color="muted">Agrega los ejercicios que hiciste. Un día de solo cardio puede ir sin ejercicios.</Txt> : null}
        {fields.exercises.map((ex, i) => {
          const name = nameOf(ex.exerciseId);
          const atMaxSets = ex.sets.length >= MAX_SETS_PER_EXERCISE;
          return (
            <Card key={ex.exerciseId} style={{ padding: 16, gap: 8 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginVertical: -8, marginRight: -8 }}>
                <Txt v="bodyStrong" accessibilityRole="header" numberOfLines={1} style={{ flex: 1 }}>{name}</Txt>
                <IconButton icon="trash" label={`Quitar ${name}`} onPress={() => removeExercise(i)} />
              </View>
              {ex.sets.map((set, j) => (
                <SetRow
                  key={j}
                  ref={(el) => { const k = repsKey(ex.exerciseId, j); if (el) repsRefs.current.set(k, el); else repsRefs.current.delete(k); }}
                  invalid={errorAt?.exercise === i && errorAt.set === j ? errorAt.field : undefined}
                  index={j + 1}
                  exerciseName={name}
                  value={set}
                  onChange={(next) => patchExercise(i, ex.sets.map((x, k) => (k === j ? next : x)))}
                  onRemove={ex.sets.length > 1 ? () => patchExercise(i, ex.sets.filter((_, k) => k !== j)) : undefined}
                />
              ))}
              <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                <Button
                  small
                  variant="ghost"
                  icon="plus"
                  label="Serie"
                  accessibilityLabel={`Agregar serie a ${name}`}
                  disabled={atMaxSets}
                  onPress={() => { patchExercise(i, [...ex.sets, nextSet(ex.sets)]); setFocus({ key: repsKey(ex.exerciseId, ex.sets.length) }); }}
                />
                {atMaxSets ? <Txt v="small" color="muted" style={{ flex: 1 }}>{`Máximo ${MAX_SETS_PER_EXERCISE} series por ejercicio.`}</Txt> : null}
              </View>
            </Card>
          );
        })}
        <Button label="Agregar ejercicio" icon="plus" variant="secondary" disabled={atMaxExercises} onPress={() => setSheet("exercise")} />
        {atMaxExercises ? <Txt v="small" color="muted">{`Máximo ${MAX_EXERCISES} ejercicios por entrenamiento.`}</Txt> : null}
      </View>

      {empty ? null : <Button label="Guardar como rutina" variant="ghost" disabled={pending} onPress={() => setSheet("saveRoutine")} />}
      <FieldNote error={error} />
      <View style={{ gap: 8 }}>
        <Button label="Guardar" pending={pending} onPress={save} />
        {initial ? <Button label="Borrar registro" variant="ghost" disabled={pending} onPress={() => setSheet("delete")} /> : null}
      </View>

      <ExercisePicker
        open={sheet === "exercise"}
        exercises={options}
        usedIds={fields.exercises.map((e) => e.exerciseId)}
        onClose={close}
        onPick={(ex) => addExercise(ex.id)}
        onCreated={(ex) => setOptions((o) => [...o, ex])}
        onRenamed={(id, name) => setOptions((o) => o.map((x) => (x.id === id ? { ...x, name } : x)))}
        onArchived={(id) => setOptions((o) => o.map((x) => (x.id === id ? { ...x, archived: true } : x)))}
      />
      <RoutinePicker open={sheet === "routine"} routines={routines} exerciseCount={(r) => dropArchived(r.exerciseIds, activeIds).ids.length} onClose={close} onPick={pickRoutine} />
      <SaveRoutineSheet
        open={sheet === "saveRoutine"}
        exerciseIds={fields.exercises.map((e) => e.exerciseId)}
        activeIds={activeIds}
        onClose={close}
        onSaved={(r) => { setRoutines((rs) => [...rs, r]); setRoutineId(r.id); close(); }}
      />
      <Sheet open={sheet === "delete"} title="¿Borrar este registro?" onClose={close}>
        <Txt color="muted">Se borran los ejercicios y las series de este día. Tu check-in no cambia.</Txt>
        <View style={{ gap: 8 }}>
          <Button label="Borrar registro" pending={pending} onPress={() => void remove()} />
          <Button label="Cancelar" variant="secondary" onPress={close} />
        </View>
      </Sheet>
    </View>
  );
}
