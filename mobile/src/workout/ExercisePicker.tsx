import { useState } from "react";
import { useWindowDimensions, View } from "react-native";
import { norm, type ExerciseOption } from "@/components/logs/workout-view";
import { DAY_TYPE_LABEL, MUSCLE_GROUPS, type MuscleGroup } from "@/domain/logs";
import { actions } from "../api/actions";
import { useAction } from "../api/use-action";
import { Button, Card, Chip, ChipRow, FieldNote, IconButton, Input, SectionHeader, Sheet, Txt } from "../ui";
import { PickRow } from "./PickRow";

export type { ExerciseOption };

/** Two buttons side by side: cancel and the action. */
function Pair({ confirm, pending, onCancel, onConfirm }: { confirm: string; pending: boolean; onCancel: () => void; onConfirm: () => void }) {
  return (
    <View style={{ flexDirection: "row", gap: 8 }}>
      <Button label="Cancelar" variant="secondary" onPress={onCancel} style={{ flex: 1 }} />
      <Button label={confirm} pending={pending} onPress={onConfirm} style={{ flex: 1 }} />
    </View>
  );
}

/** Sheet to add an exercise: search, the user's own (rename, archive), the catalog by muscle group and "Nuevo ejercicio". */
export function ExercisePicker({ open, exercises, usedIds, onClose, onPick, onCreated, onRenamed, onArchived }: {
  open: boolean;
  exercises: ExerciseOption[];
  /** Already in the workout: shown but not selectable. */
  usedIds: string[];
  onClose: () => void;
  onPick: (exercise: ExerciseOption) => void;
  onCreated: (exercise: ExerciseOption) => void;
  onRenamed: (id: string, name: string) => void;
  onArchived: (id: string) => void;
}) {
  const { height } = useWindowDimensions();
  const [query, setQuery] = useState("");
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState("");
  const [newGroup, setNewGroup] = useState<MuscleGroup>("legs");
  const [editing, setEditing] = useState<{ id: string; name: string } | null>(null);
  const [archiving, setArchiving] = useState<string | null>(null);
  const { run, pending, error, setError } = useAction();

  const visible = exercises.filter((e) => !e.archived && (query === "" || norm(e.name).includes(norm(query))));
  const own = visible.filter((e) => e.own);

  function reset() {
    setQuery("");
    setCreating(false);
    setNewName("");
    setEditing(null);
    setArchiving(null);
    setError(null);
  }
  const create = () =>
    run(() => actions.entrenamiento.createExercise({ name: newName, group: newGroup }), {
      success: (r) => {
        const created: ExerciseOption = { id: r.id, name: newName.trim(), group: newGroup, own: true, archived: false };
        onCreated(created);
        reset();
        onPick(created);
      },
    });
  const rename = ({ id, name }: { id: string; name: string }) =>
    run(() => actions.entrenamiento.renameExercise(id, name), { success: () => { onRenamed(id, name.trim()); setEditing(null); } });
  const archive = (id: string) => run(() => actions.entrenamiento.archiveExercise(id), { success: () => { onArchived(id); setArchiving(null); } });

  function row(e: ExerciseOption) {
    if (editing?.id === e.id)
      return (
        <View key={e.id} style={{ gap: 8, paddingVertical: 8 }}>
          <Input label="Nombre del ejercicio" value={editing.name} maxLength={60} onChangeText={(name) => setEditing({ id: e.id, name })} />
          <Pair confirm="Guardar" pending={pending} onCancel={() => setEditing(null)} onConfirm={() => void rename(editing)} />
        </View>
      );
    if (archiving === e.id)
      return (
        <View key={e.id} style={{ gap: 8, paddingVertical: 8 }}>
          <Txt>{`¿Archivar ${e.name}?`}</Txt>
          <Txt v="small" color="muted">Deja de aparecer aquí. Tus registros anteriores no cambian.</Txt>
          <Pair confirm="Archivar" pending={pending} onCancel={() => setArchiving(null)} onConfirm={() => void archive(e.id)} />
        </View>
      );
    const used = usedIds.includes(e.id);
    return (
      <View key={e.id} style={{ flexDirection: "row", alignItems: "center" }}>
        <PickRow name={e.name} note={used ? "Ya está" : undefined} disabled={used} onPress={() => { reset(); onPick(e); }} />
        {e.own ? (
          <>
            <IconButton icon="pencil-simple" label={`Renombrar ${e.name}`} onPress={() => { setError(null); setEditing({ id: e.id, name: e.name }); }} />
            <IconButton icon="archive" label={`Archivar ${e.name}`} onPress={() => { setError(null); setArchiving(e.id); }} />
          </>
        ) : null}
      </View>
    );
  }

  return (
    <Sheet open={open} title="Agregar ejercicio" onClose={() => { reset(); onClose(); }}>
      {/* tall, so the sheet does not jump while the search narrows the list */}
      <View style={{ minHeight: height * 0.7, gap: 16 }}>
        <Input label="Buscar" value={query} placeholder="Sentadilla, remo…" autoCorrect={false} returnKeyType="search" onChangeText={setQuery} />
        {creating ? (
          <Card pad>
            <Input label="Nombre del ejercicio" value={newName} maxLength={60} placeholder="Remo Pendlay" onChangeText={setNewName} />
            <ChipRow>{MUSCLE_GROUPS.map((g) => <Chip key={g} label={DAY_TYPE_LABEL[g]} selected={newGroup === g} onPress={() => setNewGroup(g)} />)}</ChipRow>
            <Pair confirm="Crear" pending={pending} onCancel={() => setCreating(false)} onConfirm={() => void create()} />
          </Card>
        ) : (
          <Button label="Nuevo ejercicio" icon="plus" variant="secondary" onPress={() => { setNewName(query.trim()); setError(null); setCreating(true); }} />
        )}
        <FieldNote error={error} />
        {own.length > 0 ? <View style={{ gap: 4 }}><SectionHeader label="Tus ejercicios" /><View>{own.map(row)}</View></View> : null}
        {MUSCLE_GROUPS.map((g) => {
          const items = visible.filter((e) => !e.own && e.group === g);
          return items.length > 0 ? <View key={g} style={{ gap: 4 }}><SectionHeader label={DAY_TYPE_LABEL[g]} /><View>{items.map(row)}</View></View> : null;
        })}
        {visible.length === 0 ? <Txt color="muted">Nada con ese nombre. Puedes crearlo con “Nuevo ejercicio”.</Txt> : null}
      </View>
    </Sheet>
  );
}
