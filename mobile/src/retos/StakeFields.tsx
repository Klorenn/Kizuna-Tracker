import { View } from "react-native";
import { fineText, noteFor, stakeView, typedFine } from "@/components/challenge-form-logic";
import { STAKE_CATEGORIES, type StakeCategory } from "@/lib/challenge-form";
import { Input, Segmented, Txt } from "../ui";

export type Stake = { category: StakeCategory; fine: string; note: string };

/** "Si no cumples": the kind of stake and its amount or text. The copy that changes per form comes in. */
export function StakeFields({ stake, onChange, fineLabel, finePlaceholder, fineHelper, noteHelper, children }: {
  stake: Stake; onChange: (s: Stake) => void; fineLabel: string; finePlaceholder: string; fineHelper: (amount: string) => string; noteHelper: (hasPreset: boolean) => string; children?: React.ReactNode;
}) {
  const { category, fine, note } = stake;
  const v = stakeView(category, fine, note);
  return (
    <View style={{ gap: 8 }}>
      <Txt v="small">Si no cumples</Txt>
      <Segmented label="Si no cumples" fit="content" value={category} options={STAKE_CATEGORIES} onChange={(next) => next !== category && onChange({ category: next, fine, note: noteFor(next, note) })} />
      {category === "money" ? (
        <Input
          label={fineLabel}
          prefix="$"
          keyboardType="number-pad"
          autoComplete="off"
          placeholder={finePlaceholder}
          value={fineText(fine)}
          onChangeText={(t) => onChange({ ...stake, fine: typedFine(t, fine) })}
          helper={v.fields.fineAmount > 0 ? fineHelper(v.fineShown) : undefined}
        />
      ) : null}
      {v.written ? (
        <Input
          label={v.noteLabel}
          autoComplete="off"
          maxLength={80}
          placeholder={v.preset ?? "Escribe la consecuencia"}
          value={note}
          onChangeText={(t) => onChange({ ...stake, note: t.slice(0, 80) })}
          helper={noteHelper(Boolean(v.preset))}
        />
      ) : null}
      {children}
    </View>
  );
}
