import { useEffect, useState } from "react";
import { View } from "react-native";
import { routineCountLabel } from "@/components/logs/workout-view";
import { archivedNote, dropArchived, editRoutineDraft, MAX_ROUTINES, ROUTINE_NAME_MAX, type Routine, type RoutineDraft, type RoutineDraftAction } from "@/domain/routines";
import { actions } from "../api/actions";
import { useAction } from "../api/use-action";
import { Button, FieldNote, IconButton, Input, Sheet, Txt } from "../ui";
import { ExercisePicker, type ExerciseOption } from "./ExercisePicker";
import { PickRow } from "./PickRow";

type Editing = { id: string | null; draft: RoutineDraft; note?: string | null };

/** Lists the user's routines and edits them in a sheet (name, exercises, order, delete). */
export function RoutineManager({ routines, exercises }: { routines: Routine[]; exercises: ExerciseOption[] }) {
  const [options, setOptions] = useState(exercises);
  useEffect(() => setOptions(exercises), [exercises]);
  const [editing, setEditing] = useState<Editing | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const { run, pending, error, setError } = useAction();

  const atLimit = routines.length >= MAX_ROUTINES;
  const activeIds = new Set(options.filter((o) => !o.archived).map((o) => o.id));
  const nameOf = (id: string) => options.find((o) => o.id === id)?.name ?? "Ejercicio";
  const dispatch = (a: RoutineDraftAction) => setEditing((e) => (e ? { ...e, draft: editRoutineDraft(e.draft, a) } : e));

  function openRoutine(r: Routine) {
    const { ids, dropped } = dropArchived(r.exerciseIds, activeIds);
    setEditing({ id: r.id, draft: { name: r.name, exerciseIds: ids }, note: archivedNote(dropped) });
  }
  function close() {
    setEditing(null);
    setPickerOpen(false);
    setConfirmDelete(false);
    setError(null);
  }
  const save = ({ id, draft }: Editing) => run(() => actions.rutinas.saveRoutine({ id, name: draft.name, exerciseIds: draft.exerciseIds }), { success: close });
  async function remove(id: string) {
    if (!(await run(() => actions.rutinas.deleteRoutine(id), { success: close }))) setConfirmDelete(false);
  }

  const draft = editing?.draft;
  return (
    <View style={{ gap: 16 }}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
        <Txt v="small" color="muted">{`${routines.length}/${MAX_ROUTINES}`}</Txt>
        <Button small label="Nueva rutina" icon="plus" disabled={atLimit} onPress={() => setEditing({ id: null, draft: { name: "", exerciseIds: [] } })} />
      </View>
      {atLimit ? <Txt v="small" color="muted">{`Puedes tener hasta ${MAX_ROUTINES} rutinas.`}</Txt> : null}
      {routines.length === 0 ? (
        <Txt color="muted">Aún no tienes rutinas.</Txt>
      ) : (
        <View>{routines.map((r) => <PickRow key={r.id} name={r.name} note={routineCountLabel(dropArchived(r.exerciseIds, activeIds).ids.length)} onPress={() => openRoutine(r)} />)}</View>
      )}

      <Sheet open={editing !== null && !pickerOpen && !confirmDelete} title={editing?.id ? "Editar rutina" : "Nueva rutina"} onClose={close}>
        {editing && draft ? (
          <>
            <Input label="Nombre de la rutina" value={draft.name} maxLength={ROUTINE_NAME_MAX} placeholder="Pierna A" onChangeText={(name) => dispatch({ type: "rename", name })} />
            <View>
              {draft.exerciseIds.map((id, i) => (
                <View key={id} style={{ flexDirection: "row", alignItems: "center" }}>
                  <Txt numberOfLines={1} style={{ flex: 1 }}>{nameOf(id)}</Txt>
                  <IconButton icon="arrow-up" label={`Subir ${nameOf(id)}`} disabled={i === 0} onPress={() => dispatch({ type: "move", index: i, dir: -1 })} />
                  <IconButton icon="arrow-down" label={`Bajar ${nameOf(id)}`} disabled={i === draft.exerciseIds.length - 1} onPress={() => dispatch({ type: "move", index: i, dir: 1 })} />
                  <IconButton icon="x" label={`Quitar ${nameOf(id)}`} onPress={() => dispatch({ type: "remove", index: i })} />
                </View>
              ))}
            </View>
            {editing.note ? <Txt v="small" color="muted">{editing.note}</Txt> : null}
            <Button label="Agregar ejercicio" variant="secondary" onPress={() => setPickerOpen(true)} />
            <FieldNote error={error} />
            <Button label="Guardar" pending={pending} onPress={() => void save(editing)} />
            {editing.id ? <Button label="Borrar rutina" variant="ghost" disabled={pending} onPress={() => setConfirmDelete(true)} /> : null}
          </>
        ) : null}
      </Sheet>

      <ExercisePicker
        open={pickerOpen}
        exercises={options}
        usedIds={draft?.exerciseIds ?? []}
        onClose={() => setPickerOpen(false)}
        onPick={(ex) => { dispatch({ type: "add", id: ex.id }); setPickerOpen(false); }}
        onCreated={(ex) => setOptions((o) => [...o, ex])}
        onRenamed={(id, name) => setOptions((o) => o.map((x) => (x.id === id ? { ...x, name } : x)))}
        onArchived={(id) => setOptions((o) => o.map((x) => (x.id === id ? { ...x, archived: true } : x)))}
      />

      <Sheet open={confirmDelete} title="¿Borrar esta rutina? Tus entrenamientos pasados no se borran." onClose={() => setConfirmDelete(false)}>
        <View style={{ flexDirection: "row", gap: 8 }}>
          <Button label="Cancelar" variant="secondary" disabled={pending} onPress={() => setConfirmDelete(false)} style={{ flex: 1 }} />
          <Button label="Borrar" pending={pending} onPress={() => { if (editing?.id) void remove(editing.id); }} style={{ flex: 1 }} />
        </View>
      </Sheet>
    </View>
  );
}
