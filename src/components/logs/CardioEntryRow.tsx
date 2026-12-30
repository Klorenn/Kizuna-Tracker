import { PencilSimple, Trash } from "@phosphor-icons/react/dist/ssr";
import { IconButton } from "@/components/ui/IconButton";
import { cardioRowDetail, cardioRowText, type CardioRowEntry } from "./cardio-fields";

export { cardioRowText, type CardioRowEntry };

/**
 * One outing of a day: "Trote · 5,2 km · 29:40 · 5:42 /km" (swimming has no pace per km), with
 * the effort and note under it. Props: the outing plus `onEdit` / `onDelete` (both optional: without
 * them the row is read-only).
 */
export function CardioEntryRow({
  entry,
  onEdit,
  onDelete,
  disabled = false,
}: {
  entry: CardioRowEntry;
  onEdit?: () => void;
  onDelete?: () => void;
  disabled?: boolean;
}) {
  const detail = cardioRowDetail(entry);
  return (
    <li className="flex items-center gap-2 py-1">
      <div className="min-w-0 flex-1">
        <p className="font-mono text-body text-ink">{cardioRowText(entry)}</p>
        {detail ? <p className="truncate text-small text-muted">{detail}</p> : null}
      </div>
      {onEdit ? (
        <IconButton label="Editar salida" onClick={onEdit} disabled={disabled}>
          <PencilSimple size={20} weight="light" aria-hidden />
        </IconButton>
      ) : null}
      {onDelete ? (
        <IconButton label="Borrar salida" onClick={onDelete} disabled={disabled}>
          <Trash size={20} weight="light" aria-hidden />
        </IconButton>
      ) : null}
    </li>
  );
}
