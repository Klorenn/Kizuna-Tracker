import { useState } from "react";
import { Pressable } from "react-native";
import { actions } from "../api/actions";
import { useAction } from "../api/use-action";
import { PhosphorIcon } from "../icons/svg";
import { useTheme } from "../theme/ThemeProvider";
import { Button, FieldNote, Input, Segmented, Sheet, Txt } from "../ui";
import { OptionalPicker, SelectField } from "./pickers";

type Kind = "weekly" | "total";
const KINDS = [{ value: "weekly", label: "Semanal" }, { value: "total", label: "Total" }] as const;

/** The "Nueva meta" button and its sheet. */
export function NewGoalSheet({ habits }: { habits: { id: string; name: string }[] }) {
  const { colors } = useTheme();
  const save = useAction();
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState("");
  const [kind, setKind] = useState<Kind>("weekly");
  const [target, setTarget] = useState("");
  const [deadline, setDeadline] = useState<string | null>(null);
  const habitId = habits.some((h) => h.id === picked) ? picked : (habits[0]?.id ?? "");
  const off = habits.length === 0;

  const submit = () =>
    void save.run(() => actions.metas.createGoal({ habitId, kind, target: Number(target), deadline: kind === "total" ? deadline : null }), {
      success: () => {
        setOpen(false);
        setTarget("");
        setDeadline(null);
      },
    });

  return (
    <>
      <Pressable accessibilityRole="button" accessibilityLabel="Nueva meta" accessibilityState={{ disabled: off }} disabled={off} onPress={() => setOpen(true)} style={({ pressed }) => ({ minHeight: 44, flexDirection: "row", alignItems: "center", gap: 4, opacity: pressed ? 0.6 : 1 })}>
        <PhosphorIcon name="plus" size={16} color={off ? colors.muted : colors.accent} />
        <Txt v="section" color={off ? "muted" : "accent"}>Nueva meta</Txt>
      </Pressable>
      <Sheet open={open} title="Nueva meta" onClose={() => setOpen(false)}>
        <SelectField label="Hábito" options={habits.map((h) => ({ value: h.id, label: h.name }))} value={habitId} onChange={setPicked} />
        <Segmented<Kind> label="Tipo de meta" options={KINDS} value={kind} onChange={setKind} />
        <Input label={kind === "weekly" ? "Días por semana" : "Cantidad de check-ins"} keyboardType="number-pad" value={target} onChangeText={setTarget} />
        {kind === "total" ? <OptionalPicker mode="date" label="Fecha límite (opcional)" clearLabel="Quitar fecha límite" value={deadline} onChange={setDeadline} /> : null}
        <FieldNote error={save.error} />
        <Button label="Crear meta" pending={save.pending} disabled={!habitId || target === ""} onPress={submit} />
      </Sheet>
    </>
  );
}
