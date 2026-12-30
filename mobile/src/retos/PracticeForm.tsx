import { useState } from "react";
import { View } from "react-native";
import { stakeView } from "@/components/challenge-form-logic";
import { validatePracticeInput } from "@/domain/personal-challenge";
import { actions } from "../api/actions";
import { useAction } from "../api/use-action";
import { useSaved } from "../data/use-saved";
import { Button, Card, FieldNote, Input, Screen, Txt } from "../ui";
import { AskButton } from "./ChallengeCard";
import { practica } from "./load";
import { SelectField } from "./parts";
import { StakeFields, type Stake } from "./StakeFields";

export function PracticaScreen() {
  const saved = useSaved(["retos", "practica"], practica);
  const { habits = [], open } = saved.data ?? {};
  return (
    <Screen title="Práctica" back="/retos" saved={saved}>
      <Txt color="muted">Un reto contra ti, para probar qué pasa si no cumples, sin un amigo. No entra en Deudas. Dura de 1 a 4 semanas y cuenta esta semana.</Txt>
      {open ? (
        <Card pad>
          <Txt v="bodyMedium">{open.name}</Txt>
          <Txt v="small">{open.line}</Txt>
          <Txt v="small" color="muted">Esto es un ensayo. No entra en Deudas.</Txt>
          <ClosePractice id={open.id} />
        </Card>
      ) : habits.length === 0 ? (
        <Card pad><Txt>Crea un hábito primero. Puede ser privado.</Txt></Card>
      ) : (
        <PracticeForm habits={habits} />
      )}
    </Screen>
  );
}

export function PracticeForm({ habits }: { habits: { id: string; name: string }[] }) {
  const save = useAction();
  const [picked, setHabitId] = useState(habits[0]?.id ?? "");
  // a fresh read may no longer have the habit the saved copy started on
  const habitId = habits.some((h) => h.id === picked) ? picked : (habits[0]?.id ?? "");
  const [target, setTarget] = useState("3");
  const [weeks, setWeeks] = useState("1");
  const [stake, setStake] = useState<Stake>({ category: "money", fine: "1000", note: "" });
  const input = { habitId, target: Number(target), weeks: Number(weeks), ...stakeView(stake.category, stake.fine, stake.note).fields };
  return (
    <View style={{ gap: 20 }}>
      <SelectField label="Hábito" value={habitId} onChange={setHabitId} options={habits.map((h) => ({ value: h.id, label: h.name }))} />
      <Input label="Días por semana" keyboardType="number-pad" value={target} onChangeText={setTarget} />
      <Input label="Semanas (1 a 4)" keyboardType="number-pad" value={weeks} onChangeText={setWeeks} />
      <StakeFields
        stake={stake}
        onChange={setStake}
        fineLabel="Multa de práctica"
        finePlaceholder="1.000"
        fineHelper={(amount) => `Si no llegas, anotas ${amount}. No entra en Deudas.`}
        noteHelper={(preset) => (preset ? "Puedes cambiarlo. Se anota en la práctica y no entra en Deudas." : "Se anota en la práctica. No entra en Deudas.")}
      >
        {stake.category === "none" ? <Txt v="small" color="muted">Si no llegas, queda anotado. No entra en Deudas.</Txt> : null}
      </StakeFields>
      <FieldNote error={save.error} />
      <Button label={save.pending ? "Creando…" : "Empezar la práctica"} disabled={!validatePracticeInput(input).ok} pending={save.pending} onPress={() => void save.run(() => actions.practica.startPractice(input))} />
    </View>
  );
}

export function ClosePractice({ id }: { id: string }) {
  const save = useAction();
  return (
    <AskButton
      label="Eliminar"
      pendingLabel="Eliminando…"
      variant="secondary"
      title="¿Eliminar esta práctica?"
      body="No se puede deshacer."
      confirm="Eliminar"
      save={save}
      onConfirm={() => void save.run(() => actions.practica.cancelPractice(id))}
    />
  );
}
