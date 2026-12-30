import { useState } from "react";
import { View } from "react-native";
import { editStakeLine, stakeView } from "@/components/challenge-form-logic";
import type { Frequency } from "@/domain/types";
import { MAX_WEEKS, validateChallengeTerms, type StakeCategory } from "@/lib/challenge-form";
import { actions } from "../api/actions";
import { useAction } from "../api/use-action";
import { Button, FieldNote, Segmented, Txt } from "../ui";
import { NoteBox, Stepper, useGoTo } from "./parts";
import { StakeFields, type Stake } from "./StakeFields";

export function ChallengeEditForm({ id, otherName, frequency, weeks, minWeeks, fineAmount, stakeNote, stakeCategory, frequencyLocked, severalItems, doneHref }: {
  id: string;
  otherName: string;
  frequency: Frequency;
  weeks: number;
  minWeeks: number;
  fineAmount: number;
  stakeNote: string;
  stakeCategory: StakeCategory;
  /** Closed periods keep their old grid, so daily/weekly stays put. */
  frequencyLocked: boolean;
  severalItems: boolean;
  doneHref: string;
}) {
  const goTo = useGoTo();
  const save = useAction();
  const [type, setType] = useState<"daily" | "weekly">(frequency.type === "daily" ? "daily" : "weekly");
  const [target, setTarget] = useState(frequency.type === "weekly" ? frequency.target : 4);
  const [duration, setDuration] = useState(Math.max(weeks, minWeeks));
  const [stake, setStake] = useState<Stake>({ category: stakeCategory, fine: fineAmount > 0 ? String(fineAmount) : "", note: stakeNote });
  const view = stakeView(stake.category, stake.fine, stake.note);
  const input = { id, frequency: type === "daily" ? ({ type } as const) : ({ type, target } as const), weeks: duration, ...view.fields };

  return (
    <View style={{ gap: 20 }}>
      <View style={{ gap: 8 }}>
        <Txt v="small">Frecuencia</Txt>
        {frequencyLocked ? (
          <Txt>{`${type === "weekly" ? "Semanal" : "Diario"}. Ya hay períodos cerrados, así que eso se queda.`}</Txt>
        ) : (
          <Segmented label="Frecuencia" value={type} onChange={setType} options={[{ value: "daily", label: "Diario" }, { value: "weekly", label: "Semanal" }]} />
        )}
        {type === "weekly" ? <Stepper label="Veces por semana" value={target} min={1} max={7} onChange={setTarget} /> : null}
        <Stepper label="Duración en semanas" value={duration} min={Math.min(MAX_WEEKS, Math.max(1, minWeeks))} max={MAX_WEEKS} onChange={setDuration} />
        {severalItems ? <Txt v="small" color="muted">Los días por semana pasan a valer para los sub-retos que siguen abiertos.</Txt> : null}
      </View>
      <StakeFields
        stake={stake}
        onChange={setStake}
        fineLabel="Multa por falla (CLP)"
        finePlaceholder="2.500"
        fineHelper={(amount) => `Si no cumples, le debes ${amount} a ${otherName}.`}
        noteHelper={() => "Se anota en el reto y no entra en Deudas."}
      />
      <NoteBox icon="receipt">
        <Txt v="small">{`${editStakeLine(stake.category, view)} Las deudas ya anotadas se quedan como están. Esto vale para lo que todavía no se cerró. La app solo lo anota; no cobra ni paga.`}</Txt>
      </NoteBox>
      <FieldNote error={save.error} />
      <Button label={save.pending ? "Guardando…" : "Guardar"} disabled={!validateChallengeTerms(input).ok} pending={save.pending} onPress={() => void save.run(() => actions.retos.updateChallenge(input), { success: () => goTo(doneHref) })} />
    </View>
  );
}
