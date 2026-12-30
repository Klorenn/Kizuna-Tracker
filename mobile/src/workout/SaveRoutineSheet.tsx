import { useState } from "react";
import { View } from "react-native";
import { dropArchived, ROUTINE_NAME_MAX, type Routine } from "@/domain/routines";
import { ROUTINE_ERRORS } from "@/lib/workout-copy";
import { actions } from "../api/actions";
import { useAction } from "../api/use-action";
import { Button, FieldNote, Input, Sheet } from "../ui";

/** Sheet that asks for a name and saves the workout's exercises as a routine. */
export function SaveRoutineSheet({ open, exerciseIds, activeIds, onClose, onSaved }: { open: boolean; exerciseIds: string[]; activeIds: ReadonlySet<string>; onClose: () => void; onSaved: (routine: Routine) => void }) {
  const [name, setName] = useState("");
  const { run, pending, error, setError } = useAction();
  function close() {
    setName("");
    setError(null);
    onClose();
  }
  function save() {
    const { ids } = dropArchived(exerciseIds, activeIds);
    if (ids.length === 0) return setError(ROUTINE_ERRORS.routine_empty);
    void run(() => actions.rutinas.saveRoutine({ id: null, name, exerciseIds: ids }), {
      toast: "Rutina guardada",
      success: (r) => {
        setName("");
        onSaved({ id: r.id, name: name.trim(), exerciseIds: ids });
      },
    });
  }
  return (
    <Sheet open={open} title="Guardar como rutina" onClose={close}>
      <Input label="Nombre de la rutina" value={name} maxLength={ROUTINE_NAME_MAX} placeholder="Pierna A" onChangeText={setName} />
      <FieldNote error={error} />
      <View style={{ flexDirection: "row", gap: 8 }}>
        <Button label="Cancelar" variant="secondary" disabled={pending} onPress={close} style={{ flex: 1 }} />
        <Button label="Guardar" pending={pending} onPress={save} style={{ flex: 1 }} />
      </View>
    </Sheet>
  );
}
