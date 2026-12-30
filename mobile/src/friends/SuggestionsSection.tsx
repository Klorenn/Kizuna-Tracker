import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { ActivityIndicator, View } from "react-native";
import type { Person } from "@/lib/discover-data";
import { useOpen } from "../nav/open-path";
import { useTheme } from "../theme/ThemeProvider";
import { ListCard, ListRow, SectionHeader, Txt } from "../ui";
import { DiscoverPersonRow } from "./FriendActions";
import { LoadFailed } from "./parts";

/**
 * Amigos > Sugerencias. Answering one row reads the list again without that person: the rows stay as they are, with their
 * new state, until you leave the screen. `people` is null when the read failed, undefined while it runs.
 */
export function SuggestionsSection({ people }: { people: Person[] | null | undefined }) {
  const { colors } = useTheme();
  const open = useOpen();
  const [frozen, setFrozen] = useState<Person[] | null>(null);
  useFocusEffect(useCallback(() => () => setFrozen(null), []));
  const shown = frozen ?? people;
  const explore = () => open("/amigos/explorar");
  return (
    <View style={{ gap: 8 }}>
      <SectionHeader label="Sugerencias" action="Ver todos" onAction={explore} />
      {shown === undefined ? (
        <ActivityIndicator accessibilityLabel="Cargando" color={colors.accent} />
      ) : shown === null ? (
        <LoadFailed />
      ) : (
        <ListCard>
          {shown.length === 0 ? (
            <ListRow label={<Txt v="small" color="muted">No hay sugerencias por ahora</Txt>} trailing={<Txt v="smallMedium">Explorar personas</Txt>} accessibilityLabel="Explorar personas" onPress={explore} />
          ) : (
            shown.map((p) => <DiscoverPersonRow key={`${p.id}:${p.relation}`} person={p} onDone={() => setFrozen((f) => f ?? shown)} />)
          )}
        </ListCard>
      )}
    </View>
  );
}
