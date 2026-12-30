import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, FlatList, RefreshControl, View } from "react-native";
import { LOAD_PEOPLE_COPY, LONG_QUERY_COPY, normalizeQuery, SHORT_QUERY_COPY } from "@/lib/discover-data";
import { useSaved } from "../data/use-saved";
import { supabase } from "../lib/supabase";
import { useTheme } from "../theme/ThemeProvider";
import { Button, Card, FieldNote, savedLabel, Screen, Txt } from "../ui";
import { DiscoverPersonRow, type RowState } from "./FriendActions";
import { loadPeoplePage, type PeoplePage } from "./load";
import { CardRow, LoadFailed } from "./parts";
import { PeopleSearch } from "./PeopleSearch";
import { ShareProfileButton } from "./ShareProfileButton";

/** Explorar: everybody, or who matches the search. */
export function ExplorarScreen() {
  const { q } = useLocalSearchParams<{ q?: string }>();
  const [term, setTerm] = useState(typeof q === "string" ? q : "");
  const check = normalizeQuery(term);
  return (
    <Screen title="Explorar" back="/amigos" fixed testID="explorar">
      <View style={{ paddingHorizontal: 20, paddingTop: 8, paddingBottom: 16 }}>
        <PeopleSearch defaultValue={term} onSearch={setTerm} />
      </View>
      {check.kind === "short" || check.kind === "long" ? (
        <Txt color="muted" accessibilityLiveRegion="polite" style={{ paddingHorizontal: 20 }}>{check.kind === "short" ? SHORT_QUERY_COPY : LONG_QUERY_COPY}</Txt>
      ) : (
        <ExploreList key={check.kind === "ok" ? check.q : ""} query={check.kind === "ok" ? check.q : null} />
      )}
    </Screen>
  );
}

/**
 * The first page is saved; "Ver más" appends the next one. Once a row was answered or a page added, the list stays as it is
 * (a new read would take away the person just answered) until it is pulled down.
 */
function ExploreList({ query }: { query: string | null }) {
  const { colors } = useTheme();
  const first = useSaved(["personas", query ?? ""], (client) => loadPeoplePage(client, query));
  const [kept, setKept] = useState<PeoplePage | null>(null);
  const [answered, setAnswered] = useState<Record<string, RowState>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pulling, setPulling] = useState(false);
  const page = kept ?? first.data;

  async function more(from: PeoplePage) {
    setBusy(true);
    setError(null);
    try {
      const next = await loadPeoplePage(supabase(), query, from.people.length);
      const seen = new Set(from.people.map((p) => p.id));
      setKept({ people: [...from.people, ...next.people.filter((p) => !seen.has(p.id))], hasMore: next.hasMore });
    } catch {
      setError(LOAD_PEOPLE_COPY);
    } finally {
      setBusy(false);
    }
  }
  const pull = async () => {
    setPulling(true);
    await first.refresh();
    setKept(null);
    setAnswered({});
    setPulling(false);
  };

  if (!page)
    return <View style={{ paddingHorizontal: 20 }}>{first.failed && !first.refreshing ? <LoadFailed /> : <ActivityIndicator accessibilityLabel="Cargando" color={colors.accent} />}</View>;
  return (
    <FlatList
      data={page.people}
      keyExtractor={(p) => `${p.id}:${p.relation}`}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 32 }}
      refreshControl={<RefreshControl refreshing={pulling} onRefresh={() => void pull()} colors={[colors.accent]} progressBackgroundColor={colors.surface} />}
      ListHeaderComponent={first.failed ? <Txt v="small" color="muted" style={{ paddingBottom: 8 }}>{`Sin conexión · ${savedLabel(first.savedAt)}`}</Txt> : undefined}
      renderItem={({ item, index }) => (
        <CardRow i={index} n={page.people.length}>
          <DiscoverPersonRow
            person={item}
            answered={answered[item.id]}
            onDone={(state) => {
              setKept((k) => k ?? page);
              setAnswered((a) => ({ ...a, [item.id]: state }));
            }}
          />
        </CardRow>
      )}
      ListEmptyComponent={
        query ? (
          <Txt color="muted">Nadie coincide con esa búsqueda.</Txt>
        ) : (
          <Card pad>
            <Txt color="muted">Todavía no hay más personas por aquí. Invita a alguien con tu enlace.</Txt>
            <ShareProfileButton kind="invite" label="Invitar" />
          </Card>
        )
      }
      ListFooterComponent={
        <View style={{ gap: 8, paddingTop: 16 }}>
          <FieldNote error={error} />
          {page.hasMore ? <Button variant="secondary" label={busy ? "Cargando…" : "Ver más"} disabled={busy} onPress={() => void more(page)} /> : null}
        </View>
      }
    />
  );
}
