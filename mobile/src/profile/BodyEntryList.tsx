import { useState } from "react";
import { View } from "react-native";
import { entryDateLabel } from "@/components/profile/body-view";
import { formatKg1 } from "@/domain/body";
import type { LocalDate } from "@/domain/types";
import { actions } from "../api/actions";
import { useAction } from "../api/use-action";
import { useTheme } from "../theme/ThemeProvider";
import { ConfirmSheet, IconButton, Txt } from "../ui";

export type BodyEntry = { id: string; date: LocalDate; kg: number };

/** Private weigh-ins, newest first, each with a delete that asks first. Owner-only data. */
export function BodyEntryList({ entries, today }: { entries: BodyEntry[]; today: LocalDate }) {
  const { colors } = useTheme();
  const remove = useAction();
  const [target, setTarget] = useState<BodyEntry | null>(null);
  const close = () => {
    setTarget(null);
    remove.setError(null);
  };
  return (
    <>
      {entries.map((e, i) => (
        <View key={e.id} style={{ minHeight: 52, flexDirection: "row", alignItems: "center", gap: 12, paddingLeft: 16, paddingRight: 4, borderTopWidth: i > 0 ? 1 : 0, borderTopColor: colors.line }}>
          <Txt color="muted" style={{ flex: 1 }}>{entryDateLabel(e.date, today)}</Txt>
          <Txt v="mono" style={{ fontSize: 17 }}>{formatKg1(e.kg)}</Txt>
          <IconButton icon="trash" label={`Borrar el registro del ${entryDateLabel(e.date, today)}`} onPress={() => setTarget(e)} />
        </View>
      ))}
      <ConfirmSheet
        open={target !== null}
        title="Borrar registro"
        body={target ? <Txt>{`Se borra tu peso del ${entryDateLabel(target.date, today)}: ${formatKg1(target.kg)}. No se puede deshacer.`}</Txt> : null}
        confirm="Borrar registro"
        error={remove.error}
        onConfirm={() => target && remove.run(() => actions.cuerpo.deleteBodyWeight(target.id), { success: close })}
        onClose={close}
      />
    </>
  );
}
