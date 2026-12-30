import { monthRowValue } from "@/domain/outings";
import { useOpen } from "../nav/open-path";
import { ListCard, ListRow } from "../ui";
import { LoadFailed } from "./LoadFailed";

/** "Este mes · 0 de 1", the way into the map from Hoy and Metas. */
export function MonthFloorRow({ read }: { read: { ok: true; completed: number } | { ok: false } }) {
  const open = useOpen();
  const value = monthRowValue(read);
  if (value === null) return <LoadFailed onRetry={() => open("/mapa")} />;
  return (
    <ListCard>
      <ListRow icon="map-trifold" label="Este mes" value={value} mono chevron onPress={() => open("/mapa")} />
    </ListCard>
  );
}
