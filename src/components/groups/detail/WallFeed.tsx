"use client";

/**
 * WallFeed: the check-ins of the group's linked habits, newest first, grouped by day.
 *
 * Props: `groupId`, `wall` (GroupWallPage | null: null = the read failed), `today` (optional local
 * date "YYYY-MM-DD" for the "Hoy"/"Ayer" labels; without it the device's date is used after mount),
 * `actions` (`Pick<GroupActions, "loadMoreWall">` and optional `votePhoto`), `retryHref`, `color` (group colour key).
 * States: failed, empty, pages with "Ver más" (appended through `actions.loadMoreWall`, de-duplicated
 * by `checkinId`, with its own pending and error states). Photos are private: their signed URLs
 * come from `useSignedUrls` and the images load lazily.
 * Of each member it shows name, @usuario, avatar, the check-in's date (the day group) and the photo.
 * On a photo reto, each photo shows O and X, the counts, and "Faltan N aprobaciones" until it counts.
 */
import { ImageBroken } from "@phosphor-icons/react";
import { memo, useEffect, useRef, useState } from "react";
import { LoadFailed } from "@/components/LoadFailed";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { deviceTimeZone, localDate } from "@/domain/dates";
import { photoVoteWindowOpen } from "@/domain/group-photo-votes";
import { toHabitColor } from "@/domain/habit-colors";
import { groupByDay } from "@/lib/feed";
import type { GroupActions, GroupResult, GroupRetoEntry, GroupWallCursor, GroupWallItem, GroupWallPage } from "@/lib/groups-contract";
import { unitWord } from "../list/format";
import { CONNECTION_ERROR, safeAction } from "@/lib/safe-action";
import { ZoomablePhoto } from "@/components/ui/PhotoZoom";
import { resignProof, useSignedUrls } from "@/lib/use-signed-urls";
import { PhotoVoteBar } from "../vote/PhotoVoteBar";
import { appendWallPage, initialWall, plainDayLabel, type WallState } from "./group-logic";
import { ErrorLine, PersonLink } from "./parts";

/** One "Ver más": the next page appended to what is on screen, or the same state carrying the error. */
export async function fetchMoreWall(
  state: WallState,
  groupId: string,
  loadMore: (groupId: string, cursor: GroupWallCursor) => Promise<GroupResult<GroupWallPage>>,
): Promise<WallState> {
  if (!state.next) return state;
  const cursor = state.next;
  const r = await safeAction(() => loadMore(groupId, cursor));
  if (!r.ok) return { ...state, error: r.error || CONNECTION_ERROR };
  return r.value.ok ? appendWallPage(state, r.value.data) : { ...state, error: r.value.error };
}

/** The photo of a check-in: a fixed frame (no layout shift) on the dark media surface. */
function Photo({ url: initial, name, path }: { url: string | null | undefined; name: string; path: string }) {
  // an <img> that fails (expired signed URL) is re-signed once; a second failure shows "Foto no disponible" (no loops)
  const [override, setOverride] = useState<{ from: string; url: string | null } | null>(null);
  const tried = useRef(false);
  const url = override && override.from === initial ? override.url : initial;
  return (
    <div
      aria-busy={url === undefined}
      className="relative flex aspect-4/3 w-full items-center justify-center overflow-hidden rounded-md bg-media"
    >
      {url ? (
        <ZoomablePhoto
          src={url}
          alt={`Foto de ${name}`}
          className="absolute inset-0"
          imgClassName="size-full object-cover"
          loading="lazy"
          decoding="async"
          onError={() => {
            if (tried.current) return setOverride({ from: initial ?? "", url: null });
            tried.current = true;
            void resignProof(path).then((u) => setOverride({ from: initial ?? "", url: u }));
          }}
        />
      ) : url === null ? (
        <span className="flex items-center gap-1.5 text-small text-on-media/80">
          <ImageBroken size={18} weight="light" aria-hidden />
          Foto no disponible
        </span>
      ) : (
        <span className="sr-only">Cargando foto</span>
      )}
    </div>
  );
}

function cantidadAmount(item: GroupWallItem, retos: readonly GroupRetoEntry[] | undefined): string {
  if (item.amount === null) return "";
  const reto = retos?.find((r) => r.id === item.retoId);
  const label = reto?.kind === "cantidad" ? reto.quantity.label : null;
  const unit = item.unit ? unitWord(item.unit, item.amount, label) : "";
  return unit ? `${item.amount} ${unit}` : String(item.amount);
}

/** A photo reto row: the photo is there, approvals are known, and the photo either still needs votes or already has some. */
function showsPhotoVotes(item: GroupWallItem): boolean {
  return (
    item.kind === "marca" &&
    Boolean(item.photoPath) &&
    item.approvalsNeeded !== null &&
    (!item.photoCounts || item.oCount > 0 || item.xCount > 0)
  );
}

function WallEntry({
  item,
  url,
  retos,
  groupId,
  myUserId,
  now,
  archived,
  votePhoto,
}: {
  item: GroupWallItem;
  url: string | null | undefined;
  retos?: readonly GroupRetoEntry[];
  groupId: string;
  myUserId?: string;
  now?: number;
  archived: boolean;
  votePhoto?: GroupActions["votePhoto"];
}) {
  if (item.kind === "cantidad") {
    return (
      <li className="flex flex-col gap-2 px-4 py-3">
        <div className="flex items-center gap-3">
          <PersonLink person={item} />
          <span className="shrink-0 text-small text-ink">{cantidadAmount(item, retos)}</span>
        </div>
      </li>
    );
  }
  const approvalsNeeded = item.approvalsNeeded;
  const votes = showsPhotoVotes(item) && approvalsNeeded !== null;
  return (
    <li className="flex flex-col gap-2 px-4 py-3">
      <div className="flex items-center gap-3">
        <PersonLink person={item} />
        <span className="shrink-0 text-small text-muted">{item.photoPath ? "Subió su foto" : "Registró"}</span>
      </div>
      {item.photoPath ? <Photo url={url} name={item.displayName} path={item.photoPath} /> : null}
      {votes && approvalsNeeded !== null ? (
        <PhotoVoteBar
          groupId={groupId}
          checkinId={item.checkinId}
          ownerName={item.displayName}
          oCount={item.oCount}
          xCount={item.xCount}
          myVote={item.myVote}
          approvalsNeeded={approvalsNeeded}
          windowOpen={now !== undefined && photoVoteWindowOpen(item.createdAt, now)}
          isOwner={Boolean(myUserId) && item.userId === myUserId}
          archived={archived}
          votePhoto={votePhoto}
        />
      ) : null}
    </li>
  );
}

/**
 * One loaded page, memoized on its own items: "Ver más" appends a page without re-rendering the
 * ones already on screen. A page that starts on the previous page's last day skips its label.
 */
export const WallChunk = memo(function WallChunk({
  items,
  today,
  continuesFrom,
  signedUrls,
  signedAt,
  retos,
  groupId,
  myUserId,
  now,
  archived,
  votePhoto,
}: {
  items: GroupWallItem[];
  signedAt?: number;
  /** URLs the server signed with the page (paths it lacks are signed in the browser). */
  signedUrls?: Record<string, string>;
  retos?: readonly GroupRetoEntry[];
  groupId: string;
  myUserId?: string;
  now?: number;
  archived: boolean;
  votePhoto?: GroupActions["votePhoto"];
  /** The viewer's date, or null while unknown (plain dates then). */
  today: string | null;
  continuesFrom: string | null;
}) {
  const urls = useSignedUrls(items.flatMap((i) => (i.photoPath ? [i.photoPath] : [])), signedUrls, signedAt);
  return groupByDay(items, today ?? "0000-01-01", continuesFrom).map((g) => {
    const label = today === null ? plainDayLabel(g.date) : g.label;
    return (
    <section key={`${g.date}-${g.items[0].checkinId}`} aria-label={label} className="flex flex-col gap-2">
      {g.continued ? null : <h3 className="section-label flex h-6 items-center pt-1 text-muted">{label}</h3>}
      <Card>
        <ul className="divide-y divide-line">
          {g.items.map((i) => (
            <WallEntry
              key={i.checkinId}
              item={i}
              url={i.photoPath ? urls[i.photoPath] : undefined}
              retos={retos}
              groupId={groupId}
              myUserId={myUserId}
              now={now}
              archived={archived}
              votePhoto={votePhoto}
            />
          ))}
        </ul>
      </Card>
    </section>
    );
  });
});

/** The viewer's date for the day labels: the page's own `today` when given, else the device's after mount. */
function useToday(provided: string | undefined): string | null {
  const [device, setDevice] = useState<string | null>(null);
  useEffect(() => {
    // the device clock is only consulted when the page gave no date
    if (!provided) setDevice(localDate(new Date(), deviceTimeZone()));
  }, [provided]);
  // null until known: the labels are plain dates (never "Hoy"/"Ayer"), equal on server and first client render
  return provided ?? device;
}

export function WallFeed({
  groupId,
  wall,
  today,
  actions,
  retryHref,
  color,
  signedUrls,
  signedAt,
  retos,
  myUserId,
  now,
  archived = false,
}: {
  groupId: string;
  /** When the server signed `signedUrls` (Date.now()). */
  signedAt?: number;
  /** Photo URLs signed on the server with the page, so the first paint has them. */
  signedUrls?: Record<string, string>;
  wall: GroupWallPage | null;
  today?: string;
  actions: Pick<GroupActions, "loadMoreWall"> & Partial<Pick<GroupActions, "votePhoto">>;
  retryHref: string;
  color: string;
  retos?: readonly GroupRetoEntry[];
  myUserId?: string;
  /** Page clock (epoch ms) for the 24-hour vote window. */
  now?: number;
  archived?: boolean;
}) {
  const [state, setState] = useState<WallState | null>(() => (wall ? initialWall(wall) : null));
  // a refresh hands down a new page: start over from it (adjust state during render)
  const [seen, setSeen] = useState(wall);
  if (seen !== wall) {
    setSeen(wall);
    setState(wall ? initialWall(wall) : null);
  }
  const inFlight = useRef(false);
  const [busy, setBusy] = useState(false);
  const day = useToday(today);

  if (!wall || !state) return <LoadFailed href={retryHref} />;

  async function more(current: WallState) {
    if (inFlight.current) return; // a second tap before the re-render cannot ask twice
    inFlight.current = true;
    setBusy(true);
    try {
      setState(await fetchMoreWall(current, groupId, actions.loadMoreWall));
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  const empty = state.pages.length === 0;
  return (
    <div data-habit-color={toHabitColor(color)} aria-busy={busy} className="flex flex-col gap-2">
      {empty ? (
        <Card>
          <EmptyState title="Aún no hay registros en este grupo." body="Cuando alguien registre, lo verás aquí." />
        </Card>
      ) : (
        state.pages.map((items, i) => {
          const prev = state.pages[i - 1];
          return (
            <WallChunk
              key={items[0].checkinId}
              items={items}
              today={day}
              continuesFrom={prev ? prev[prev.length - 1].localDate : null}
              signedUrls={signedUrls}
              signedAt={signedAt}
              retos={retos}
              groupId={groupId}
              myUserId={myUserId}
              now={now}
              archived={archived}
              votePhoto={actions.votePhoto}
            />
          );
        })
      )}
      {state.error ? <ErrorLine>{state.error}</ErrorLine> : null}
      {state.next || state.error ? (
        <Button variant="secondary" disabled={busy || !state.next} onClick={() => more(state)} className="mt-2">
          {busy ? "Cargando…" : state.error ? "Reintentar" : "Ver más"}
        </Button>
      ) : null}
    </div>
  );
}
