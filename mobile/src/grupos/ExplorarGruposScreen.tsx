import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, FlatList, View } from "react-native";
import { cardRetoLines, memberCountLabel } from "@/components/groups/list/format";
import type { GroupPublicPreview } from "@/lib/groups-contract";
import { PhosphorIcon } from "../icons/svg";
import { useOpen } from "../nav/open-path";
import { useTheme } from "../theme/ThemeProvider";
import { Button, Card, FieldNote, Input, Screen, Txt } from "../ui";
import { useExplore, type ExplorePage, type Pages } from "./data";
import { LoadFailed } from "../habits/LoadFailed";
import { GroupIconTile, NumText } from "./parts";
import { useTint } from "./tint";

function ExploreCard({ group }: { group: GroupPublicPreview }) {
  const { colors } = useTheme();
  const { solid } = useTint(group.color);
  const open = useOpen();
  const retos = cardRetoLines(group.retos);
  const members = `${memberCountLabel(group.memberCount)}${group.full ? " · Completo" : ""}`;
  return (
    <Card pad bar={solid} onPress={() => open(`/grupos/${group.id}/vista`)} label={[group.name, ...retos, group.description, members].filter(Boolean).join(", ")}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <GroupIconTile icon={group.icon} color={group.color} />
        <View style={{ flex: 1, gap: 2 }}>
          <Txt v="bodyStrong" numberOfLines={1}>{group.name}</Txt>
          {retos.map((line) => <NumText key={line} v="small" color="muted" numberOfLines={1}>{line}</NumText>)}
          {group.description ? <Txt v="small" color="muted" numberOfLines={1}>{group.description}</Txt> : null}
        </View>
        <PhosphorIcon name="caret-right" color={colors.muted} />
      </View>
      <NumText v="small">{members}</NumText>
    </Card>
  );
}

/** "Ver más" of a paged list, with its own waiting and failed states. */
export function More({ pages }: { pages: Pages<unknown> }) {
  if (!pages.hasMore) return null;
  return (
    <View style={{ gap: 8, paddingTop: 8 }}>
      <FieldNote error={pages.moreFailed ? "No pudimos conectar. Inténtalo de nuevo en unos minutos." : null} />
      <Button variant="secondary" label={pages.moreFailed ? "Reintentar" : "Ver más"} pending={pages.loadingMore} onPress={pages.more} />
    </View>
  );
}

function Results({ query }: { query: string | null }) {
  const { colors } = useTheme();
  const pages = useExplore(query);
  if (!pages.data) return <View style={{ padding: 20 }}>{pages.failed && !pages.refreshing ? <LoadFailed onRetry={() => void pages.refresh()} /> : <ActivityIndicator accessibilityLabel="Cargando" color={colors.accent} />}</View>;
  // a group created between two pages can come twice
  const groups = [...new Map(pages.data.flatMap((p: ExplorePage) => p.groups).map((g) => [g.id, g])).values()];
  return (
    <FlatList
      data={groups}
      keyExtractor={(g) => g.id}
      renderItem={({ item }) => <ExploreCard group={item} />}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{ gap: 16, paddingHorizontal: 20, paddingTop: 16, paddingBottom: 32 }}
      refreshing={false}
      onRefresh={() => void pages.refresh()}
      ListEmptyComponent={<Card pad><Txt color="muted">{query ? "Ningún grupo coincide con esa búsqueda." : "Todavía no hay grupos públicos."}</Txt></Card>}
      ListFooterComponent={<More pages={pages} />}
    />
  );
}

export function ExplorarGruposScreen() {
  const { q } = useLocalSearchParams<{ q?: string }>();
  const [text, setText] = useState(q ?? "");
  const [query, setQuery] = useState((q ?? "").trim());
  return (
    <Screen title="Explorar grupos" back="/grupos" fixed>
      <View style={{ paddingHorizontal: 20 }}>
        <Input label="Buscar por nombre" hideLabel placeholder="Buscar por nombre" value={text} onChangeText={setText} onSubmitEditing={() => setQuery(text.trim())} returnKeyType="search" autoCapitalize="none" autoCorrect={false} maxLength={41} />
      </View>
      {query.length > 40 ? <View style={{ padding: 20 }}><Txt color="muted">Esa búsqueda es demasiado larga.</Txt></View> : <Results key={query} query={query || null} />}
    </Screen>
  );
}
