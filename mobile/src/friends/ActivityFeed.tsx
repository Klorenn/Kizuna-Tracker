import { memo, useState, type ReactNode } from "react";
import { View } from "react-native";
import type { FeedCursor, FeedEntry, FeedFilter, FeedPage } from "@/lib/feed";
import { useSession } from "../auth/session";
import { supabase } from "../lib/supabase";
import { Button, Card, Chip, ChipRow, EmptyState, FieldNote, Txt } from "../ui";
import { ActivityDays } from "./ActivityItem";
import { addPage, freshStream, mergeFirstPage, type Streams } from "./feed-streams";
import { loadActividad } from "./load";

const FILTERS: { key: FeedFilter; label: string }[] = [
  { key: "all", label: "Todo" },
  { key: "photos", label: "Fotos" },
];

/** One loaded page, memoized: "Ver más" does not render again the ones already on screen. */
const FeedChunk = memo(function FeedChunk(props: { items: FeedEntry[]; today: string; continuesFrom: string | null }) {
  return <ActivityDays {...props} />;
});

/** Amigos "Actividad": day groups, filter chips and "Ver más" (20 per page). */
export function ActivityFeed({ initial, initialError = null, today, empty }: {
  initial: FeedPage;
  /** the first page could not be read: a retry instead of a false "no activity" */
  initialError?: string | null;
  today: string;
  /** shown when there is nothing at all (no friends yet, or friends without activity) */
  empty: { title: string; body: string; action?: ReactNode };
}) {
  const userId = useSession().session?.user.id ?? "";
  const [filter, setFilter] = useState<FeedFilter>("all");
  const [streams, setStreams] = useState<Streams>({ all: freshStream(initial, initialError) });
  const [busy, setBusy] = useState<Partial<Record<FeedFilter, boolean>>>({});
  const [seen, setSeen] = useState({ initial, initialError });
  if (seen.initial !== initial || seen.initialError !== initialError) {
    setSeen({ initial, initialError });
    setStreams((s) => mergeFirstPage(s, initial, initialError, filter));
  }

  async function fetchPage(f: FeedFilter, cursor: FeedCursor | null) {
    if (busy[f]) return;
    setBusy((b) => ({ ...b, [f]: true }));
    const r = await loadActividad(supabase(), userId, { filter: f, cursor }).then(
      (page) => ({ page }),
      () => ({ error: "No pudimos cargar la actividad. Inténtalo de nuevo." }),
    );
    setStreams((s) => addPage(s, f, cursor, r));
    setBusy((b) => ({ ...b, [f]: false }));
  }

  const stream = streams[filter];
  const nothing = stream !== undefined && !stream.error && stream.pages.every((p) => p.length === 0);
  return (
    <View style={{ gap: 8 }}>
      <ChipRow>
        {FILTERS.map((f) => (
          <Chip key={f.key} label={f.label} selected={filter === f.key} onPress={() => { setFilter(f.key); if (!streams[f.key]) void fetchPage(f.key, null); }} />
        ))}
      </ChipRow>
      {FILTERS.map(({ key }) => {
        // the other list stays mounted, so its reactions and its place are there on the way back
        const pages = streams[key]?.pages ?? [];
        return (
          <View key={key} style={{ gap: 8, display: key === filter ? "flex" : "none" }}>
            {pages.map((items, i) => <FeedChunk key={i} items={items} today={today} continuesFrom={pages[i - 1]?.at(-1)?.localDate ?? null} />)}
          </View>
        );
      })}
      {nothing ? (
        <Card>
          {filter === "photos" ? <EmptyState title="Aún no hay fotos" body="Cuando tus amigos suban una foto de prueba, la verás aquí." /> : <EmptyState {...empty} />}
        </Card>
      ) : null}
      {!stream && busy[filter] ? <Txt v="small" color="muted" center style={{ paddingVertical: 16 }}>Cargando…</Txt> : null}
      <FieldNote error={stream?.error} />
      {stream && (stream.next || stream.error) ? (
        <Button variant="secondary" label={busy[filter] ? "Cargando…" : stream.error ? "Reintentar" : "Ver más"} disabled={busy[filter]} onPress={() => void fetchPage(filter, stream.next)} />
      ) : null}
    </View>
  );
}
