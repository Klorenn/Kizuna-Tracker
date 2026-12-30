import { useState } from "react";
import { View } from "react-native";
import { defaultAcceptSelection } from "@/lib/challenge-accept";
import { directAcceptHabitId, eligibleFor, itemRowText, itemSummary, type ItemRowData } from "@/lib/item-accept";
import { actions } from "../api/actions";
import { useAction } from "../api/use-action";
import { Button, FieldNote, Sheet, Txt } from "../ui";
import { AcceptOptions, type AcceptHabit } from "./AcceptOptions";

/**
 * One live sub-reto of a challenge. Proposed ones carry the actions: the player whose turn it is accepts (with one of
 * their habits) or declines, the proposer withdraws.
 */
export function ChallengeItemRow({ item, otherName, habits }: { item: ItemRowData; otherName: string; /** the viewer's own habits that may join a challenge */ habits: AcceptHabit[] }) {
  const [sheet, setSheet] = useState(false);
  const save = useAction();
  const choices = eligibleFor(habits, item.requiresPhoto);
  const [choice, setChoice] = useState(() => defaultAcceptSelection(item.theirName, choices).selected);
  // the picker only holds existing habits: a "Crear" selection is not offered here
  const picked = choices.some((h) => h.id === choice) ? choice : (choices[0]?.id ?? "");
  const text = itemRowText(item, otherName);
  const accept = (habitId: string) => void save.run(() => actions.retos.respondChallengeItem(item.id, true, habitId), { success: () => setSheet(false) });

  return (
    <View style={{ gap: 8, paddingVertical: 12 }}>
      <View style={{ gap: 2 }}>
        <Txt v="bodyMedium">{text.title}</Txt>
        <Txt v="small" color="muted">{itemSummary(item.target, item.requiresPhoto) + (text.status ? ` · ${text.status}` : "")}</Txt>
      </View>
      {sheet ? null : <FieldNote error={save.error} />}
      {item.pendingFor === "me" ? (
        <View style={{ flexDirection: "row", gap: 8 }}>
          <Button label="Rechazar" variant="secondary" disabled={save.pending} style={{ flex: 1 }} onPress={() => void save.run(() => actions.retos.respondChallengeItem(item.id, false))} />
          <Button
            label="Aceptar"
            disabled={save.pending}
            style={{ flex: 1 }}
            onPress={() => {
              const direct = directAcceptHabitId(item.theirName, choices);
              if (direct) accept(direct);
              else setSheet(true);
            }}
          />
        </View>
      ) : null}
      {item.pendingFor === "them" ? <Button label="Retirar" variant="ghost" pending={save.pending} onPress={() => void save.run(() => actions.retos.withdrawChallengeItem(item.id))} /> : null}
      <Sheet
        open={sheet}
        title="Elige tu hábito"
        onClose={() => setSheet(false)}
        footer={
          <>
            <FieldNote error={save.error} />
            <Button label="Aceptar sub-reto" pending={save.pending} disabled={!picked} onPress={() => accept(picked)} />
            <Button label="Cancelar" variant="ghost" onPress={() => setSheet(false)} />
          </>
        }
      >
        {choices.length === 0 ? (
          <Txt accessibilityRole="alert">{`No tienes un hábito disponible${item.requiresPhoto ? " con foto en vivo" : ""} para este sub-reto. Crea uno primero.`}</Txt>
        ) : (
          <AcceptOptions otherName={otherName} proposedName={item.theirName} createSubline="" createSimple={false} habits={choices} canCreate={false} selected={picked} onSelect={setChoice} />
        )}
      </Sheet>
    </View>
  );
}
