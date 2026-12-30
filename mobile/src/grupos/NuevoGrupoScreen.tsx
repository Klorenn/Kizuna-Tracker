import { useState } from "react";
import { View } from "react-native";
import { habitChoiceIfEligible, normalizeDraft, validateGroupDraft } from "@/components/groups/create/logic";
import { EMPTY_MARCA } from "@/components/groups/detail/reto-form";
import { DEFAULT_HABIT_COLOR, toHabitColor } from "@/domain/habit-colors";
import { eligibleGroupHabits, eligibleOptsForReto } from "@/domain/group-habits";
import { GROUP_LIMITS, type GroupDraft, type GroupReto } from "@/lib/groups-contract";
import { useAction } from "../api/use-action";
import { ColorPicker } from "../habits/ColorPicker";
import { useOpen } from "../nav/open-path";
import { Button, Card, FieldNote, Input, Screen, Txt } from "../ui";
import { GROUP, useHabitOptions, type HabitOptions } from "./data";
import { HabitChoice } from "./HabitLinks";
import { IconField, RetoFields, VisibilityChoice } from "./RetoFields";

const EMPTY: GroupDraft = { name: "", icon: "target", color: DEFAULT_HABIT_COLOR, description: "", reto: EMPTY_MARCA, habit: { kind: "create" }, visibility: "private" };

function GroupForm({ options }: { options: HabitOptions }) {
  const open = useOpen();
  const save = useAction();
  const [raw, setDraft] = useState(EMPTY);
  const [tried, setTried] = useState(false);
  const [done, setDone] = useState(false);
  const eligible = (reto: GroupReto) => eligibleGroupHabits(options.candidates, new Set(options.linkedIds), eligibleOptsForReto(reto));
  const habits = eligible(raw.reto);
  // a chosen habit stays only while it fits the reto
  const draft = { ...raw, habit: habitChoiceIfEligible(raw.habit, habits) };
  const errors = tried ? validateGroupDraft(draft) : {};
  const set = (patch: Partial<GroupDraft>) => setDraft((d) => {
    const next = { ...d, ...patch };
    return { ...next, habit: habitChoiceIfEligible(next.habit, eligible(next.reto)) };
  });
  const submit = () => {
    setTried(true);
    save.setError(null);
    if (Object.keys(validateGroupDraft(draft)).length > 0) return;
    void save.run(() => GROUP.create(normalizeDraft(draft)), {
      success: (r) => {
        setDone(true); // stays blocked while it navigates
        open(`/grupos/${r.data.id}`, "replace");
      },
    });
  };
  return (
    <View style={{ gap: 16 }}>
      <Input label="Nombre del grupo" autoComplete="off" value={draft.name} onChangeText={(name) => set({ name })} error={errors.name} helper={errors.name ? undefined : `Entre ${GROUP_LIMITS.nameMin} y ${GROUP_LIMITS.nameMax} letras.`} />
      <Input label="Descripción (opcional)" autoComplete="off" value={draft.description} onChangeText={(description) => set({ description })} error={errors.description} helper={errors.description ? undefined : `Hasta ${GROUP_LIMITS.descriptionMax} letras.`} />
      <IconField label="Ícono del grupo" value={draft.icon} onChange={(icon) => set({ icon })} />
      <ColorPicker value={toHabitColor(draft.color)} onChange={(color) => set({ color })} />
      <VisibilityChoice value={draft.visibility === "public" ? "public" : "private"} onChange={(visibility) => set({ visibility })} />
      <RetoFields reto={draft.reto} onChange={(reto) => set({ reto })} errors={errors} placeholder="Ir al gym" helper={`Hasta ${GROUP_LIMITS.commitmentMax} letras.`} />
      <View style={{ gap: 8 }}>
        <Txt v="small">Tu hábito para este grupo</Txt>
        <HabitChoice commitmentName={draft.reto.name} habits={habits} value={draft.habit} onChange={(habit) => set({ habit })} />
        <FieldNote error={errors.habit} />
      </View>
      <FieldNote error={save.error} />
      <Button label="Crear grupo" pending={save.pending || done} onPress={submit} />
    </View>
  );
}

export function NuevoGrupoScreen() {
  const open = useOpen();
  const options = useHabitOptions();
  return (
    <Screen title="Nuevo grupo" back="/grupos" saved={options}>
      {!options.data ? null : options.data.canCreate ? <GroupForm options={options.data} /> : (
        <Card pad>
          <Txt>{`Ya estás en ${GROUP_LIMITS.groupsPerPerson} grupos. Sal de uno para crear otro.`}</Txt>
          <Button label="Ir a Grupos" variant="secondary" onPress={() => open("/grupos", "replace")} />
        </Card>
      )}
    </Screen>
  );
}
