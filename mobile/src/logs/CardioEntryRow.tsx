import { View } from "react-native";
import { cardioRowDetail, cardioRowText, type CardioRowEntry } from "@/components/logs/cardio-fields";
import { IconButton, Txt } from "../ui";

export { cardioRowText, type CardioRowEntry };

/** One outing of a day, with its effort and note under it. Without `onEdit` / `onDelete` it only shows. */
export function CardioEntryRow({ entry, onEdit, onDelete, disabled = false }: { entry: CardioRowEntry; onEdit?: () => void; onDelete?: () => void; disabled?: boolean }) {
  const detail = cardioRowDetail(entry);
  return (
    <View style={{ minHeight: 52, flexDirection: "row", alignItems: "center", gap: 4, paddingVertical: 4 }}>
      <View style={{ flex: 1 }}>
        <Txt v="mono">{cardioRowText(entry)}</Txt>
        {detail ? <Txt v="small" color="muted" numberOfLines={1}>{detail}</Txt> : null}
      </View>
      {onEdit ? <IconButton icon="pencil-simple" label="Editar salida" disabled={disabled} onPress={onEdit} /> : null}
      {onDelete ? <IconButton icon="trash" label="Borrar salida" disabled={disabled} onPress={onDelete} /> : null}
    </View>
  );
}
