import { useState } from "react";
import { ActivityIndicator, Pressable, View } from "react-native";
import { cantidadUnit, isComplied, sortBoard, weekRange } from "@/components/groups/detail/group-view";
import type { GroupBoardRow, GroupRetoEntry, GroupWeek } from "@/lib/groups-contract";
import { PhosphorIcon } from "../icons/svg";
import { useTheme } from "../theme/ThemeProvider";
import { SectionHeader, Sheet, Txt } from "../ui";
import { useWeek } from "./data";
import { LoadFailed } from "../habits/LoadFailed";
import { Mono, PersonLink, Pill, Rows } from "./parts";
import { useTint } from "./tint";

function BoardRow({ row, you, retos, tint }: { row: GroupBoardRow; you: boolean; retos: readonly GroupRetoEntry[]; tint: { solid: string; soft: string } }) {
  const { colors } = useTheme();
  const cantidad = row.kind === "cantidad";
  const complied = cantidad ? row.done >= row.target : isComplied(row);
  const unit = cantidad ? cantidadUnit(row, retos) : "";
  return (
    <>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <PersonLink person={row} you={you} />
        <View style={{ maxWidth: 144, alignItems: "flex-end", gap: 4 }}>
          {row.counts || cantidad ? (
            <>
              <Txt v="small" style={{ textAlign: "right" }}><Mono>{cantidad ? row.done : Math.min(row.done, 99)}</Mono> de <Mono>{row.target}</Mono>{unit ? ` ${unit}` : ""}</Txt>
              {complied ? <Pill icon="check" label="Cumplió" tint={tint.soft} /> : null}
            </>
          ) : <Txt v="small" color="muted">Empieza el lunes</Txt>}
        </View>
      </View>
      {row.counts && !cantidad ? (
        // one segment per time of the target
        <View importantForAccessibility="no-hide-descendants" style={{ flexDirection: "row", gap: 4 }}>
          {Array.from({ length: row.target }, (_, i) => <View key={i} style={{ flex: 1, height: 6, borderRadius: 3, backgroundColor: i < row.done ? tint.solid : colors.inkSoft }} />)}
        </View>
      ) : null}
    </>
  );
}

/** "Tablero": this week, one card per live reto, ordered by progress and then name. */
export function Board({ rows, retos, color, myUserId, onRetry }: { rows: GroupBoardRow[] | null; retos: GroupRetoEntry[]; color: string; myUserId: string; onRetry: () => void }) {
  const tint = useTint(color);
  const parts = rows === null || retos.length === 0 ? [{ id: "week", name: "Esta semana", rows }] : retos.map((r) => ({ id: r.id, name: r.name, rows: rows.filter((x) => x.retoId === r.id) }));
  return parts.map((p) => (
    <View key={p.id} style={{ gap: 8 }}>
      <SectionHeader label={p.name} />
      {p.rows ? <Rows items={sortBoard(p.rows)} id={(r) => r.userId}>{(r) => <BoardRow row={r} you={r.userId === myUserId} retos={retos} tint={tint} />}</Rows> : <LoadFailed onRetry={onRetry} />}
    </View>
  ));
}

const Complied = ({ week }: { week: GroupWeek }) => <Txt v="small" color="muted">Cumplieron <Mono>{week.membersComplied}</Mono> de <Mono>{week.membersCounted}</Mono></Txt>;

function WeekSheet({ groupId, week, color, onClose }: { groupId: string; week: GroupWeek; color: string; onClose: () => void }) {
  const { colors } = useTheme();
  const { soft } = useTint(color);
  const rows = useWeek(groupId, week.weekStart);
  return (
    <Sheet open title={weekRange(week.weekStart)} onClose={onClose}>
      <Complied week={week} />
      {rows.data ? (
        <Rows items={rows.data} id={(r) => r.userId}>
          {(r) => (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
              <PersonLink person={r} />
              <View style={{ alignItems: "flex-end", gap: 4 }}>
                <Txt v="small"><Mono>{r.done}</Mono> de <Mono>{r.target}</Mono></Txt>
                {r.complied ? <Pill icon="check" label="Cumplió" tint={soft} /> : null}
              </View>
            </View>
          )}
        </Rows>
      ) : rows.failed && !rows.refreshing ? <LoadFailed onRetry={() => void rows.refresh()} /> : <ActivityIndicator accessibilityLabel="Cargando" color={colors.accent} />}
    </Sheet>
  );
}

/** "Semanas anteriores": the closed weeks; each opens who complied in it. */
export function History({ weeks, groupId, color, onRetry }: { weeks: GroupWeek[] | null; groupId: string; color: string; onRetry: () => void }) {
  const { colors } = useTheme();
  const { soft } = useTint(color);
  const [open, setOpen] = useState<GroupWeek | null>(null);
  if (!weeks) return <LoadFailed onRetry={onRetry} />;
  return (
    <View style={{ gap: 8 }}>
      <SectionHeader label="Semanas anteriores" />
      {weeks.length === 0 ? <Txt color="muted">Aún no hay semanas cerradas.</Txt> : (
        <Rows items={weeks} id={(w) => w.weekStart}>
          {(w) => (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${weekRange(w.weekStart)}, cumplieron ${w.membersComplied} de ${w.membersCounted}, ${w.myComplied === null ? "aún no estabas" : w.myComplied ? "cumpliste" : "no cumpliste"}`}
              onPress={() => setOpen(w)}
              style={({ pressed }) => ({ minHeight: 44, flexDirection: "row", alignItems: "center", gap: 12, opacity: pressed ? 0.6 : 1 })}
            >
              <View style={{ flex: 1, gap: 2 }}>
                <Txt v="bodyMedium" numberOfLines={1}>{weekRange(w.weekStart)}</Txt>
                <Complied week={w} />
              </View>
              {w.myComplied === null ? <Txt v="small" color="muted">Aún no estabas</Txt> : w.myComplied ? <Pill icon="check" label="Cumpliste" tint={soft} /> : <Pill icon="minus" label="No cumpliste" />}
              <PhosphorIcon name="caret-right" size={16} color={colors.muted} />
            </Pressable>
          )}
        </Rows>
      )}
      {open ? <WeekSheet groupId={groupId} week={open} color={color} onClose={() => setOpen(null)} /> : null}
    </View>
  );
}
