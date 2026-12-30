import { useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, FlatList, RefreshControl, View } from "react-native";
import { initialSection, isJustJoined, joinQuestionVisible, showFundSection, showRejectedList, type GroupSection } from "@/components/groups/detail/fines-wiring";
import { complianceOf, linkPendingRetos, uniqueMembers } from "@/components/groups/detail/group-view";
import { FINE_RETO_COPY } from "@/components/groups/detail/reto-form";
import { commitmentLine, retoLine } from "@/components/groups/list/format";
import { deviceTimeZone, localDate } from "@/domain/dates";
import { dayMonthLabel } from "@/lib/challenge-view";
import type { GroupBoardRow, GroupDetail, GroupRetoHabitChoice } from "@/lib/groups-contract";
import { useAction } from "../api/use-action";
import { useSession } from "../auth/session";
import type { Saved } from "../data/use-saved";
import { useViewer } from "../data/viewer";
import { PhosphorIcon } from "../icons/svg";
import { useOpen } from "../nav/open-path";
import { useTheme } from "../theme/ThemeProvider";
import { Card, EmptyState, Screen, Segmented, Txt } from "../ui";
import { Board, History } from "./Board";
import { GROUP, together, useGroup, useGroupPatch, useHabitOptions, useNow, useWall } from "./data";
import { More } from "./ExplorarGruposScreen";
import { FundSection, JoinFineQuestion } from "./Fund";
import { HabitLinks } from "./HabitLinks";
import { LoadFailed } from "../habits/LoadFailed";
import { Members } from "./Members";
import { NotFound } from "./NotFound";
import { GroupIconTile, Mono, NumText } from "./parts";
import { RejectedList, WallEntry, wallRows } from "./Wall";

function Header({ detail, board }: { detail: GroupDetail; board: GroupBoardRow[] | null }) {
  const { colors } = useTheme();
  const { complied, counted } = board ? complianceOf(board) : { complied: 0, counted: 0 };
  // a group from before the retos has one commitment
  const lines = detail.retos.length > 0
    ? detail.retos.map((r) => ({ id: r.id, now: retoLine(r), next: r.next && { from: r.next.effectiveFrom, text: retoLine(r.next) } }))
    : [{ id: "commitment", now: commitmentLine(detail.commitment), next: detail.pendingCommitment && { from: detail.pendingCommitment.effectiveFrom, text: commitmentLine(detail.pendingCommitment) } }];
  return (
    <View style={{ gap: 12 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <GroupIconTile icon={detail.icon} color={detail.color} />
        <Txt v="title" accessibilityRole="header" numberOfLines={2} style={{ flex: 1 }}>{detail.name}</Txt>
      </View>
      {detail.archived ? <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}><PhosphorIcon name="archive" size={16} color={colors.ink} /><Txt v="small">Este grupo está archivado.</Txt></View> : null}
      {detail.description ? <Txt color="muted">{detail.description}</Txt> : null}
      <View style={{ gap: 4 }}>
        {lines.map((l) => (
          <View key={l.id} style={{ gap: 2 }}>
            <Txt>{l.now}</Txt>
            {l.next ? <NumText v="small" color="muted">{`Desde el lunes ${dayMonthLabel(l.next.from)}: ${l.next.text}`}</NumText> : null}
          </View>
        ))}
      </View>
      {detail.streak > 0 ? <Txt v="small" color="muted">Racha del grupo: <Mono>{detail.streak}</Mono> {detail.streak === 1 ? "semana" : "semanas"}</Txt> : null}
      {board && counted > 0 && board.every((r) => r.kind === "marca") ? <Txt v="small" color="muted">Cumplen <Mono>{complied}</Mono> de <Mono>{counted}</Mono> esta semana</Txt> : null}
    </View>
  );
}

/** A reto was added after this person joined: they still have to choose their habit for it. */
function LinkRetoPrompt({ detail }: { detail: GroupDetail }) {
  const save = useAction();
  const options = useHabitOptions();
  const [linked, setLinked] = useState<string[]>([]);
  const retos = detail.retos.filter((r) => detail.pendingLinks.includes(r.id));
  if (retos.length === 0) return null;
  if (!options.data) return options.failed && !options.refreshing ? <LoadFailed onRetry={() => void options.refresh()} /> : null;
  const submit = (links: GroupRetoHabitChoice[]) =>
    save.run(async () => {
      // what was linked before an error is not sent again
      const r = await linkPendingRetos(detail.id, links, new Set(linked), GROUP.linkReto);
      setLinked(r.linked);
      return r;
    });
  return (
    <Card pad>
      <Txt>Elige un hábito para cada reto nuevo.</Txt>
      <HabitLinks retos={retos} options={options.data} submit="Vincular" pending={save.pending} error={save.error} onSubmit={(links) => void submit(links)} />
    </Card>
  );
}

const SECTIONS: { value: GroupSection; label: string }[] = [{ value: "board", label: "Tablero" }, { value: "wall", label: "Muro" }, { value: "members", label: "Miembros" }];

/** The data of a part, or null once its read failed with no copy to show (its own section says so). Undefined: still reading. */
const part = <T,>(s: Saved<T>): T | null | undefined => s.data ?? (s.failed && !s.refreshing ? null : undefined);

function Grupo({ id, seccion, unido }: { id: string; seccion?: string; unido?: string }) {
  const { colors } = useTheme();
  const open = useOpen();
  const now = useNow();
  const myUserId = useSession().session?.user.id ?? "";
  const today = localDate(new Date(now), useViewer().data?.timezone ?? deviceTimeZone());
  const { detail, board, history, fine, fund, rejected } = useGroup(id);
  const wall = useWall(id);
  const patch = useGroupPatch(id);
  const all = together(detail, board, history, fine, fund, rejected, wall);
  const [section, setSection] = useState<GroupSection>(initialSection(seccion, true));
  const [fresh, setFresh] = useState(!seccion);
  const [pulling, setPulling] = useState(false);

  // a push says that something just changed: do not settle for a copy, however recent
  useEffect(() => {
    if (seccion) void all.refresh().finally(() => setFresh(true));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, on arriving
  }, []);

  const d = detail.data;
  const state = part(fine);
  const money = part(fund);
  const fundShown = d ? showFundSection({ role: d.role, archived: d.archived, state: state ?? null, fund: money ?? null }) && state !== undefined && money !== undefined : false;
  // asked for a fund this person does not have: stay on the board, so the section never opens by itself later
  useEffect(() => {
    if (section === "fund" && fresh && d && state !== undefined && money !== undefined && !fundShown) setSection("board");
  }, [section, fresh, d, state, money, fundShown]);

  const rows = useMemo(() => (wall.data ? wallRows(wall.data, today) : []), [wall.data, today]);
  if (d === null) return <NotFound back="/grupos" />;
  const current = section === "fund" && !fundShown ? "board" : section;
  const retry = () => void all.refresh();
  const boardRows = part(board);
  const people = boardRows ? uniqueMembers(boardRows) : null;
  const wallData = part(wall);
  const weeks = part(history);
  const rejectedItems = part(rejected);
  const panel = (name: GroupSection) => ({ gap: 16, display: current === name ? "flex" : "none" }) as const;

  const header = d ? (
    <View style={{ gap: 16 }}>
      <Header detail={d} board={boardRows ?? null} />
      {state?.active?.iAmBound && !d.archived && (d.pendingLinks.length > 0 || d.retos.some((r) => r.next)) ? <Txt>{FINE_RETO_COPY}</Txt> : null}
      {d.pendingLinks.length > 0 && !d.archived ? <LinkRetoPrompt detail={d} /> : null}
      <Segmented label="Secciones del grupo" options={fundShown ? [...SECTIONS, { value: "fund", label: "Fondo" }] : SECTIONS} value={current} onChange={setSection} />
      {/* hidden, not unmounted: each section keeps what was open or typed in it */}
      <View style={[panel("board"), { gap: 24 }]}>
        {boardRows === undefined ? null : <Board rows={boardRows} retos={d.retos} color={d.color} myUserId={myUserId} onRetry={retry} />}
        {weeks === undefined ? null : <History weeks={weeks} groupId={id} color={d.color} onRetry={retry} />}
      </View>
      <View style={panel("wall")}>
        {rejectedItems !== undefined && showRejectedList({ role: d.role, items: rejectedItems, requiresPhoto: d.retos.some((r) => r.kind === "marca" && r.requiresPhoto) || d.commitment.requiresPhoto }) ? (
          <RejectedList groupId={id} items={rejectedItems} role={d.role} archived={d.archived} onRetry={retry} />
        ) : null}
        {wallData === null ? <LoadFailed onRetry={retry} /> : null}
        {wallData && rows.length === 0 ? <Card><EmptyState title="Aún no hay registros en este grupo." body="Cuando alguien registre, lo verás aquí." /></Card> : null}
      </View>
      <View style={panel("members")}>
        {boardRows === undefined ? null : <Members detail={d} members={people} myUserId={myUserId} fineActive={Boolean(state?.active)} onPatch={patch} onLeft={() => open("/grupos", "replace")} onRetry={retry} />}
      </View>
      {fundShown ? (
        <View style={panel("fund")}>
          {state?.active && joinQuestionVisible({ justJoined: isJustJoined(unido), state }) ? <JoinFineQuestion groupId={id} fine={state.active} /> : null}
          <FundSection groupId={id} state={state ?? null} fund={money ?? null} role={d.role} archived={d.archived} myUserId={myUserId} now={now} onRetry={retry} />
        </View>
      ) : null}
      {(current === "wall" ? wallData : current === "fund" ? null : boardRows) === undefined ? <ActivityIndicator accessibilityLabel="Cargando" color={colors.accent} /> : null}
    </View>
  ) : undefined;

  return (
    <Screen back="/grupos" fixed saved={all}>
      <FlatList
        data={current === "wall" ? rows : []}
        keyExtractor={(r) => r.key}
        renderItem={({ item }) => <WallEntry row={item} signedAt={wall.savedAt ?? 0} groupId={id} retos={d?.retos ?? []} myUserId={myUserId} now={now} archived={d?.archived ?? false} onExpired={() => void wall.refresh()} />}
        ListHeaderComponent={header}
        ListFooterComponent={current === "wall" ? <More pages={wall} /> : undefined}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 8, paddingBottom: 32 }}
        refreshControl={
          <RefreshControl
            // without network a read waits for it: the line above says so, no spinner
            refreshing={pulling && !all.failed}
            colors={[colors.accent]}
            progressBackgroundColor={colors.surface}
            onRefresh={() => {
              setPulling(true);
              void all.refresh().finally(() => setPulling(false));
            }}
          />
        }
      />
    </Screen>
  );
}

/** /grupos/<id>, also from a push: `?seccion=fondo` and `?seccion=muro` open that section; another link starts the screen over. */
export function GrupoScreen() {
  const { id, seccion, unido } = useLocalSearchParams<{ id: string; seccion?: string; unido?: string }>();
  return <Grupo key={`${id}:${seccion}:${unido}`} id={id} seccion={seccion} unido={unido} />;
}
