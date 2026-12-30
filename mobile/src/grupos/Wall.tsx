import { Image } from "expo-image";
import { useRef, useState } from "react";
import { Pressable, View } from "react-native";
import { cantidadAmount, plainDayLabel, showsPhotoVotes } from "@/components/groups/detail/group-view";
import { faltanAprobacionesCopy, photoVoteState, photoVoteWindowOpen, type PhotoVote } from "@/domain/group-photo-votes";
import { groupByDay } from "@/lib/feed";
import { signProofUrls } from "@/lib/sign-proofs";
import type { GroupRetoEntry, GroupRole, GroupWallItem } from "@/lib/groups-contract";
import type { GroupRejectedItem } from "@/lib/groups-fines-contract";
import { useAction } from "../api/use-action";
import { supabase } from "../lib/supabase";
import { PhosphorIcon } from "../icons/svg";
import { useTheme } from "../theme/ThemeProvider";
import { Button, Card, FieldNote, SectionHeader, Txt, usePhotoZoom } from "../ui";
import { FINES, GROUP, type WallPage } from "./data";
import { LoadFailed } from "../habits/LoadFailed";
import { NumText, PersonLink, Rows } from "./parts";

/** O and X on a group photo. The owner only sees the counts; the others vote, and may change it, for 24 hours. */
export function PhotoVoteBar({ groupId, item, needed, canVote }: { groupId: string; item: GroupWallItem; needed: number; canVote: boolean }) {
  const save = useAction();
  const [mine, setMine] = useState<PhotoVote | null>(item.myVote);
  const state = photoVoteState({ oCount: item.oCount, approvalsNeeded: needed, windowOpen: canVote, isOwner: false });
  const button = (vote: PhotoVote, label: string) => (
    <Button
      small
      label={vote.toUpperCase()}
      variant={mine === vote ? "primary" : "secondary"}
      disabled={save.pending}
      accessibilityLabel={`${label} foto de ${item.displayName}`}
      accessibilityState={{ selected: mine === vote, disabled: save.pending }}
      onPress={() => void save.run(() => GROUP.votePhoto(groupId, item.checkinId, vote), { success: () => setMine(vote) })}
    />
  );
  return (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
        {canVote ? button("o", "O, aprobar") : null}
        {canVote ? button("x", "X, no aprobar") : null}
        <Txt v="small">{`O ${item.oCount} · X ${item.xCount}`}</Txt>
      </View>
      {!state.counts && state.missing > 0 ? <Txt v="small" color="muted">{faltanAprobacionesCopy(state.missing)}</Txt> : null}
      <FieldNote error={save.error} />
    </View>
  );
}

/** Signed URLs last 300 s. */
const REUSE_MS = 240_000;
/** A proof photo. Its URL lasts minutes but the file is kept under its path, so it is there without network; an expired URL is asked again once. */
function Photo({ url, signedAt, path, name, onExpired }: { url: string | undefined; signedAt: number; path: string; name: string; onExpired: () => void }) {
  const { colors, radius } = useTheme();
  const zoom = usePhotoZoom();
  const [bad, setBad] = useState<string | null>(null);
  const asked = useRef(false);
  const label = `Foto de ${name}`;
  const open = async (current: string) => {
    const fresh = Date.now() - signedAt < REUSE_MS ? null : (await signProofUrls(supabase(), [path]))[path];
    zoom({ uri: fresh ?? current, label });
  };
  return (
    <View style={{ aspectRatio: 4 / 3, alignItems: "center", justifyContent: "center", overflow: "hidden", borderRadius: radius.md, backgroundColor: colors.media }}>
      {url && bad !== url ? (
        <Pressable accessibilityRole="imagebutton" accessibilityLabel={label} onPress={() => void open(url)} style={{ alignSelf: "stretch", flex: 1 }}>
          <Image
            source={{ uri: url, cacheKey: path }}
            cachePolicy="disk"
            contentFit="cover"
            style={{ flex: 1 }}
            onError={() => {
              setBad(url);
              if (!asked.current) onExpired();
              asked.current = true;
            }}
          />
        </Pressable>
      ) : (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <PhosphorIcon name="image-broken" size={18} color={colors.onMedia} />
          <Txt v="small" color="onMedia">Foto no disponible</Txt>
        </View>
      )}
    </View>
  );
}

export type WallRow = { key: string; day: string } | { key: string; item: GroupWallItem; url: string | undefined; first: boolean; last: boolean };

/** The pages as the rows of one list: a label for each day and its check-ins, each check-in once. */
export function wallRows(pages: readonly WallPage[], today: string): WallRow[] {
  const urls: Record<string, string> = Object.assign({}, ...pages.map((p) => p.urls));
  const items = [...new Map(pages.flatMap((p) => p.items).map((i) => [i.checkinId, i])).values()];
  return groupByDay(items, today).flatMap((g): WallRow[] => [
    { key: g.date, day: g.label },
    ...g.items.map((item, i) => ({ key: item.checkinId, item, url: item.photoPath ? urls[item.photoPath] : undefined, first: i === 0, last: i === g.items.length - 1 })),
  ]);
}

/** One row of the wall. Consecutive check-ins of a day read as one card. */
export function WallEntry({ row, signedAt, groupId, retos, myUserId, now, archived, onExpired }: { row: WallRow; signedAt: number; groupId: string; retos: readonly GroupRetoEntry[]; myUserId: string; now: number; archived: boolean; onExpired: () => void }) {
  const { colors, radius } = useTheme();
  if ("day" in row) return <View style={{ paddingTop: 12, paddingBottom: 8 }}><SectionHeader label={row.day} /></View>;
  const { item, first, last } = row;
  const top = first ? radius.lg : 0;
  const bottom = last ? radius.lg : 0;
  const cantidad = item.kind === "cantidad";
  return (
    <View style={{ gap: 8, paddingHorizontal: 16, paddingVertical: 12, backgroundColor: colors.surface, borderColor: colors.line, borderWidth: 1, borderBottomWidth: last ? 1 : 0, borderTopLeftRadius: top, borderTopRightRadius: top, borderBottomLeftRadius: bottom, borderBottomRightRadius: bottom }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <PersonLink person={item} />
        {cantidad ? <NumText v="small">{cantidadAmount(item, retos)}</NumText> : <Txt v="small" color="muted">{item.photoPath ? "Subió su foto" : "Registró"}</Txt>}
      </View>
      {!cantidad && item.photoPath ? <Photo url={row.url} signedAt={signedAt} path={item.photoPath} name={item.displayName} onExpired={onExpired} /> : null}
      {showsPhotoVotes(item) && item.approvalsNeeded !== null ? (
        // a new vote from the server starts the bar over
        <PhotoVoteBar key={String(item.myVote)} groupId={groupId} item={item} needed={item.approvalsNeeded} canVote={item.userId !== myUserId && !archived && photoVoteWindowOpen(item.createdAt, now)} />
      ) : null}
    </View>
  );
}

function Undo({ groupId, checkinId }: { groupId: string; checkinId: string }) {
  const save = useAction();
  return (
    <>
      <Button small variant="ghost" icon="arrow-counter-clockwise" label="Deshacer rechazo" pending={save.pending} onPress={() => void save.run(() => FINES.undoRejectPhoto(groupId, checkinId))} />
      <FieldNote error={save.error} />
    </>
  );
}

/** "Fotos rechazadas" of this week: admins see all and can undo; a member sees the reasons of their own. */
export function RejectedList({ groupId, items, role, archived, onRetry }: { groupId: string; items: GroupRejectedItem[] | null; role: GroupRole; archived: boolean; onRetry: () => void }) {
  return (
    <View style={{ gap: 8 }}>
      <SectionHeader label="Fotos rechazadas" />
      {items === null ? <LoadFailed onRetry={onRetry} /> : items.length === 0 ? <Card pad><Txt color="muted">No hay fotos rechazadas esta semana.</Txt></Card> : (
        <Rows items={items} id={(i) => i.checkinId}>
          {(i) => (
            <>
              <PersonLink person={i} detail={`Foto del ${plainDayLabel(i.localDate)}`} />
              <Txt v="small">{i.reason}</Txt>
              <Txt v="small" color="muted" numberOfLines={1}>{`Rechazó ${i.rejectedByName}`}</Txt>
              {role === "admin" && !archived ? <Undo groupId={groupId} checkinId={i.checkinId} /> : null}
            </>
          )}
        </Rows>
      )}
    </View>
  );
}
