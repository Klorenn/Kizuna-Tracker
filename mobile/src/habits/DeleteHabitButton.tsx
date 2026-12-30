import { useState } from "react";
import { View } from "react-native";
import { actions } from "../api/actions";
import { useAction } from "../api/use-action";
import { useTheme } from "../theme/ThemeProvider";
import { Button, Checkbox, FieldNote, Sheet, Txt } from "../ui";
import { useReturnTo } from "./use-return-to";

/** Permanent delete behind a sheet with an explicit "no se puede deshacer". `from: "habit"` leaves the habit's own page. */
export function DeleteHabitButton({ habitId, name, from, compact = false }: { habitId: string; name: string; from: "habit" | "archived"; compact?: boolean }) {
  const { colors } = useTheme();
  const returnTo = useReturnTo();
  const remove = useAction();
  const [open, setOpen] = useState(false);
  const [understood, setUnderstood] = useState(false);
  function close() {
    setOpen(false);
    setUnderstood(false);
  }
  async function confirm() {
    // "archived" only means "no redirect": this button goes back down the stack itself
    await remove.run(() => actions.habitos.deleteHabit(habitId, "archived"), { success: () => { if (from === "habit") returnTo("/"); } });
    close(); // an error shows on the page
  }
  return (
    <View style={{ gap: 8, alignItems: compact ? "flex-end" : "stretch" }}>
      <Button variant="danger" icon="trash" small={compact} label={compact ? "Eliminar" : "Eliminar hábito"} accessibilityLabel={compact ? `Eliminar ${name}` : "Eliminar hábito"} onPress={() => setOpen(true)} />
      <FieldNote error={remove.error} />
      <Sheet open={open} title="¿Eliminar este hábito para siempre?" onClose={close}>
        <Txt color="muted">
          Se borran <Txt v="bodyMedium">{name}</Txt> y todos sus registros, fotos e historial. No se puede deshacer. Si solo quieres dejar de verlo, mejor archívalo: conserva tu historial.
        </Txt>
        <Checkbox label="Entiendo que no se puede deshacer" checked={understood} onChange={setUnderstood} />
        <View style={{ gap: 8 }}>
          <Button variant="danger" label={remove.pending ? "Eliminando…" : "Eliminar para siempre"} pending={remove.pending} disabled={!understood} onPress={() => void confirm()} style={{ borderColor: understood ? colors.alert : "transparent" }} />
          <Button variant="secondary" label="Cancelar" onPress={close} />
        </View>
      </Sheet>
    </View>
  );
}
