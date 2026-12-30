import { useState } from "react";
import { View } from "react-native";
import type { Visibility } from "@/domain/presets";
import { actions } from "../api/actions";
import { useAction } from "../api/use-action";
import { Button, ConfirmSheet, FieldNote } from "../ui";
import { DeleteHabitButton } from "./DeleteHabitButton";
import { useReturnTo } from "./use-return-to";
import { VisibilityPicker } from "./VisibilityPicker";

/** Visibility (saved on change), archive with confirmation and permanent delete. */
export function HabitSettings({ habitId, name, visibility }: { habitId: string; name: string; visibility: Visibility }) {
  const returnTo = useReturnTo();
  const save = useAction();
  const [value, setValue] = useState(visibility);
  const [confirm, setConfirm] = useState(false);
  // the edit form can change it while this page waits underneath
  const [stored, setStored] = useState(visibility);
  if (stored !== visibility) {
    setStored(visibility);
    setValue(visibility);
  }

  async function change(next: Visibility) {
    if (save.pending || next === value) return;
    const previous = value;
    setValue(next);
    if (!(await save.run(() => actions.habitos.setHabitVisibility(habitId, next)))) setValue(previous);
  }
  async function archive() {
    await save.run(() => actions.habitos.archiveHabit(habitId), { success: () => returnTo("/") });
    setConfirm(false); // an error shows on the page
  }
  return (
    <View style={{ gap: 16 }}>
      <VisibilityPicker value={value} onChange={(v) => void change(v)} />
      <FieldNote error={save.error} />
      <Button variant="ghost" label="Archivar hábito" onPress={() => setConfirm(true)} />
      <DeleteHabitButton habitId={habitId} name={name} from="habit" />
      <ConfirmSheet
        open={confirm}
        title="¿Archivar este hábito?"
        body="Dejará de aparecer en Hoy. Tu historial se conserva. Puedes recuperarlo en Ajustes, en Hábitos archivados."
        confirm="Archivar"
        danger={false}
        onConfirm={archive}
        onClose={() => setConfirm(false)}
      />
    </View>
  );
}
