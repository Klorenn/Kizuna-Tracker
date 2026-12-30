import { View } from "react-native";
import { actions } from "../api/actions";
import { useAction } from "../api/use-action";
import { useSaved } from "../data/use-saved";
import { Button, Card, EmptyState, FieldNote, Screen, Txt } from "../ui";
import { loadArchived } from "./data";
import { DeleteHabitButton } from "./DeleteHabitButton";
import { HabitIcon } from "./HabitIcon";

/** `/habitos/archivados` */
export function ArchivedScreen() {
  const saved = useSaved(["habitos-archivados"], loadArchived);
  return (
    <Screen title="Archivados" back saved={saved}>
      {saved.data?.length === 0 ? <Card><EmptyState title="No hay hábitos archivados" body="Cuando archives uno, queda acá con su historial." /></Card> : null}
      {saved.data?.length ? (
        <View style={{ gap: 12 }}>
          {saved.data.map((h) => (
            <Card key={h.id} style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 16 }}>
              <HabitIcon name={h.icon} />
              <Txt v="bodyMedium" numberOfLines={1} style={{ flex: 1 }}>{h.name}</Txt>
              <View style={{ alignItems: "flex-end", gap: 4, maxWidth: "60%" }}>
                <RestoreButton id={h.id} name={h.name} />
                <DeleteHabitButton habitId={h.id} name={h.name} from="archived" compact />
              </View>
            </Card>
          ))}
        </View>
      ) : null}
    </Screen>
  );
}

function RestoreButton({ id, name }: { id: string; name: string }) {
  const restore = useAction();
  return (
    <View style={{ alignItems: "flex-end", gap: 4 }}>
      <Button small variant="secondary" label={restore.pending ? "Volviendo…" : "Restaurar"} accessibilityLabel={`Restaurar ${name}`} pending={restore.pending} onPress={() => void restore.run(() => actions.habitos.restoreHabit(id))} />
      <FieldNote error={restore.error} />
    </View>
  );
}
