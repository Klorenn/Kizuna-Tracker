import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, FlatList, RefreshControl, View } from "react-native";
import { localDate } from "@/domain/dates";
import type { Person } from "@/lib/discover-data";
import type { FeedPage } from "@/lib/feed";
import { useSaved } from "../data/use-saved";
import { useOpen } from "../nav/open-path";
import { useTheme } from "../theme/ThemeProvider";
import { ListCard, Screen, Segmented, Txt } from "../ui";
import { ActivityFeed } from "./ActivityFeed";
import { FriendRequestRow, SentRequestRow } from "./FriendActions";
import { loadActividad, loadAmigos, loadSuggestions, type AmigosData } from "./load";
import { CardRow, LoadFailed, SectionNote, useRefreshOnFocus } from "./parts";
import { PeopleSearch } from "./PeopleSearch";
import { PersonLink } from "./PersonRow";
import { ShareProfileButton } from "./ShareProfileButton";
import { SuggestionsSection } from "./SuggestionsSection";

type Pestana = "amigos" | "invitar";
type Friend = AmigosData["friends"][number];
const TABS = [{ value: "amigos", label: "Amigos" }, { value: "invitar", label: "Invitar" }] as const;
const EMPTY_FEED: FeedPage = { items: [], next: null };
const INVITE = <ShareProfileButton kind="invite" label="Invitar" />;

function Banner({ children }: { children: string }) {
  const { colors, radius } = useTheme();
  return (
    <View accessibilityLiveRegion="polite" style={{ paddingHorizontal: 16, paddingVertical: 12, borderRadius: radius.md, backgroundColor: colors.accentSoft }}>
      <Txt v="small">{children}</Txt>
    </View>
  );
}

function Solicitudes({ incoming, sent }: Pick<AmigosData, "incoming" | "sent">) {
  if (incoming.length + sent.length === 0) return null;
  return (
    <View style={{ gap: 8 }}>
      <SectionNote label="Solicitudes" note={incoming.length === 0 ? undefined : incoming.length === 1 ? "1 nueva" : `${incoming.length} nuevas`} />
      {incoming.length > 0 ? (
        <ListCard>{incoming.map((p) => <FriendRequestRow key={p.id} id={p.id} displayName={p.displayName} username={p.username} avatar={p.avatarSrc} avatarPreset={p.avatarPreset} />)}</ListCard>
      ) : null}
      {sent.length > 0 ? (
        <>
          <Txt v="section" color="muted" accessibilityRole="header" style={{ paddingTop: 8 }}>Enviadas</Txt>
          <ListCard>{sent.map((p) => <SentRequestRow key={p.id} person={p} />)}</ListCard>
        </>
      ) : null}
    </View>
  );
}

/** Amigos: requests, activity and your people in one tab; search, suggestions and the invite link in the other. */
export function AmigosScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const open = useOpen();
  const { q, amigo, solicitudes } = useLocalSearchParams<{ q?: string; amigo?: string; solicitudes?: string }>();
  const amigos = useSaved(["amigos"], loadAmigos);
  const feed = useSaved(["actividad"], loadActividad);
  const people = useSaved<Person[]>(["sugerencias"], loadSuggestions);
  const all = [amigos, feed, people];
  const [tab, setTab] = useState<Pestana>("amigos");
  const [openRequests, setOpenRequests] = useState(false);
  const [justAdded, setJustAdded] = useState<string | null>(null);
  const [pulling, setPulling] = useState(false);
  const [generation, setGeneration] = useState(0);
  const list = useRef<FlatList<Friend>>(null);

  useRefreshOnFocus(all);
  // the notices belong to the visit that brought them
  useFocusEffect(useCallback(() => () => { setOpenRequests(false); setJustAdded(null); }, []));
  // A push or a link lands here with parameters. They are used once and dropped, so the same push works again later.
  useEffect(() => {
    if (!q && !amigo && !solicitudes) return;
    router.setParams({ q: undefined, amigo: undefined, solicitudes: undefined });
    if (q?.trim()) return open(`/amigos/explorar?q=${encodeURIComponent(q)}`);
    if (amigo && /^[a-z0-9_]{3,20}$/.test(amigo)) setJustAdded(amigo);
    if (solicitudes === "1") setOpenRequests(true);
    setTab("amigos");
    // Solicitudes is the first thing of its tab
    list.current?.scrollToOffset({ offset: 0, animated: false });
    if (amigos.data) void amigos.refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, amigo, solicitudes]);

  const pull = async () => {
    setPulling(true);
    await Promise.all(all.map((s) => s.refresh()));
    // like reloading the page: the feed goes back to its first page
    setGeneration((g) => g + 1);
    setPulling(false);
  };

  const data = amigos.data;
  const shown = (on: Pestana) => ({ gap: 16, display: tab === on ? "flex" : "none" }) as const;
  const feedFailed = !feed.data && feed.failed && !feed.refreshing;
  return (
    <Screen title="Amigos" fixed saved={amigos} testID="amigos">
      {data ? (
        <FlatList
          ref={list}
          data={tab === "amigos" ? data.friends : []}
          keyExtractor={(f) => f.id}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 8, paddingBottom: 32 }}
          refreshControl={<RefreshControl refreshing={pulling} onRefresh={() => void pull()} colors={[colors.accent]} progressBackgroundColor={colors.surface} />}
          ListHeaderComponent={
            <View style={{ gap: 16, paddingBottom: 8 }}>
              {justAdded ? <Banner>{`Ya son amigos con @${justAdded}.`}</Banner> : null}
              {openRequests && data.incoming.length === 0 && !amigos.refreshing && !amigos.failed ? <Banner>No tienes solicitudes nuevas para responder.</Banner> : null}
              <Segmented<Pestana> label="Sección de amigos" options={TABS} value={tab} onChange={setTab} />
              {/* both stay mounted: changing tabs keeps the loaded pages and the reactions */}
              <View style={shown("amigos")}>
                <Solicitudes incoming={data.incoming} sent={data.sent} />
                <View style={{ gap: 8 }}>
                  <SectionNote label="Actividad" />
                  {feed.data || feedFailed ? (
                    <ActivityFeed
                      key={generation}
                      initial={feed.data ?? EMPTY_FEED}
                      initialError={feed.data ? null : "No pudimos cargar la actividad."}
                      today={localDate(new Date(), data.timezone)}
                      empty={
                        data.friends.length === 0
                          ? { title: "Aún no tienes amigos", body: "Invita a alguien con un link o búscalo por su usuario.", action: INVITE }
                          : { title: "Todavía no hay actividad", body: "Cuando tus amigos registren un hábito, lo verás aquí.", action: INVITE }
                      }
                    />
                  ) : (
                    <ActivityIndicator accessibilityLabel="Cargando" color={colors.accent} />
                  )}
                </View>
                {data.friends.length > 0 ? <SectionNote label="Tus amigos" note={String(data.friends.length)} /> : null}
                {data.friends.length > 0 && data.streaksFailed ? <LoadFailed /> : null}
              </View>
              <View style={shown("invitar")}>
                <PeopleSearch onSearch={(term) => open(`/amigos/explorar?q=${encodeURIComponent(term)}`)} />
                <SuggestionsSection people={people.data ?? (people.failed && !people.refreshing ? null : undefined)} />
                <ShareProfileButton kind="invite" />
              </View>
            </View>
          }
          renderItem={({ item, index }) => (
            <CardRow i={index} n={data.friends.length}>
              <View style={{ flexDirection: "row", paddingHorizontal: 16, paddingVertical: 10 }}>
                <PersonLink person={item} hint={item.status ?? undefined} chevron />
              </View>
            </CardRow>
          )}
        />
      ) : null}
    </Screen>
  );
}
