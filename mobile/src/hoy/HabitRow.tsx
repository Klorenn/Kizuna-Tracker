import { memo, useState } from "react";
import { Pressable, View } from "react-native";
import { formatAmount, progressLabel, stepAmount } from "@/domain/quantity";
import { baseSubtitle, habitSubtitle, type TodayRow } from "@/domain/today";
import { VISIBILITY_LABEL } from "@/components/habit-labels";
import { addLogOffered, isWorkoutTapFlow } from "@/components/habit-row-equal";
import { PhosphorIcon } from "../icons/svg";
import { QuantitySheet } from "../logs/QuantitySheet";
import { useTheme } from "../theme/ThemeProvider";
import { CheckBox, IconButton, ProgressRing, Txt } from "../ui";

const PHOTO_SAVED = "Guardada · se envía sola";

export type RowData = {
  row: TodayRow;
  timeZone: string;
  locked: boolean;
  /** the server's check-in of today; null while it is only on this phone */
  checkinId: string | null;
  /** a proof photo of the habit waits on this phone */
  photoQueued: boolean;
  /** steps whose photo waits on this phone */
  queuedSteps: string[];
  /** sums that wait on this phone */
  queuedSums: string[];
  group: { name: string; color: string } | null;
};

/** Stable for the life of the screen, so a tap on one row draws only that row again. */
export type RowActions = {
  toggle: (row: TodayRow) => void;
  item: (row: TodayRow, itemId: string, checked: boolean) => void;
  photo: (row: TodayRow, itemId?: string) => void;
  dropPhoto: (row: TodayRow, itemId?: string) => void;
  add: (row: TodayRow, amount: number) => void;
  remove: (row: TodayRow, entryId: string) => void;
  open: (path: string) => void;
  addTime: (row: TodayRow) => void;
  addCardio: (row: TodayRow, checkinId: string) => void;
  addLog: (row: TodayRow) => void;
};

type Props = RowData & { act: RowActions };

/** The text button at the right edge: "+ Tiempo", "Añadir registro". */
function Link({ label, name, onPress }: { label: string; name: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${label}: ${name}`} onPress={onPress} style={({ pressed }) => ({ minHeight: 44, maxWidth: 130, flexShrink: 0, justifyContent: "center", opacity: pressed ? 0.6 : 1 })}>
      <Txt v="smallMedium" color="accent" style={{ textAlign: "right" }}>{label}</Txt>
    </Pressable>
  );
}

function Pill({ icon, text, label, disabled, onPress }: { icon: string; text: string; label: string; disabled?: boolean; onPress: () => void }) {
  const { colors, radius } = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={onPress} style={({ pressed }) => ({ minHeight: 44, flexShrink: 0, flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 12, borderRadius: radius.full, backgroundColor: colors.accentSoft, opacity: disabled ? 0.5 : pressed ? 0.7 : 1 })}>
      <PhosphorIcon name={icon} size={16} color={colors.accent} />
      <Txt v="smallMedium" color="accent">{text}</Txt>
    </Pressable>
  );
}

function HabitRowView({ row, timeZone, locked, checkinId, photoQueued, queuedSteps, queuedSums, group, act }: Props) {
  const { colors, habitColor } = useTheme();
  const hasItems = row.items.length > 0;
  const plain = !hasItems && !row.requiresPhoto;
  const quantity = plain && row.logType === "quantity" ? row.quantity : null;
  const needsPhoto = row.requiresPhoto && !hasItems && !row.done;
  const { done, name } = row;

  let action = null;
  if (hasItems) action = <Txt v="mono" color="muted" style={{ fontSize: 13 }}>{`${row.items.filter((i) => i.checked).length} de ${row.items.length}`}</Txt>;
  else if (quantity) action = null;
  else if (photoQueued) action = <Pill icon="camera" text="Otra" label={`Otra foto: ${name}`} disabled={locked} onPress={() => act.photo(row)} />;
  else if (plain && row.logType === "time") action = done ? <Link label="+ Tiempo" name={name} onPress={() => act.addTime(row)} /> : <Pill icon="timer" text="Medir" label={`Medir tiempo de ${name}`} onPress={() => act.open(`/habitos/${row.id}/pomodoro`)} />;
  else if (plain && row.logType === "cardio" && done && checkinId) action = <Link label="+ Salida" name={name} onPress={() => act.addCardio(row, checkinId)} />;
  else if (addLogOffered(row, checkinId !== null)) action = <Link label={row.logType === "workout" ? "Registrar entrenamiento" : "Añadir registro"} name={name} onPress={() => act.addLog(row)} />;
  else if (needsPhoto) action = <Pill icon="camera" text="Foto" label={`Foto: ${name}`} disabled={locked} onPress={() => act.photo(row)} />;

  const hit = { width: 44, height: 44, marginLeft: -10, alignItems: "center", justifyContent: "center" } as const;
  const box =
    plain || photoQueued ? (
      <Pressable accessibilityRole="checkbox" accessibilityState={locked ? { checked: done, disabled: true } : { checked: done }} accessibilityLabel={name} accessibilityHint={!done && isWorkoutTapFlow(row) ? "Marca el día y abre el registro" : undefined} onPress={locked ? undefined : () => (photoQueued ? act.dropPhoto(row) : act.toggle(row))} style={hit}>
        <CheckBox checked={done} />
      </Pressable>
    ) : needsPhoto ? (
      <Pressable accessibilityRole="button" accessibilityLabel={`Registrar ${name}`} onPress={locked ? undefined : () => act.photo(row)} style={hit}>
        <CheckBox checked={false} />
      </Pressable>
    ) : (
      <View style={hit}><CheckBox checked={done} /></View>
    );

  const subtitle = photoQueued ? PHOTO_SAVED : quantity ? baseSubtitle(row) : habitSubtitle(row);
  return (
    <View>
      <View style={{ minHeight: 60, flexDirection: "row", alignItems: "center", gap: 6, paddingVertical: 8 }}>
        {quantity ? <View style={hit} /> : box}
        <Pressable accessibilityRole="button" accessibilityLabel={`Ver ${name}`} onPress={() => act.open(`/habitos/${row.id}`)} style={({ pressed }) => ({ flex: 1, minWidth: 0, minHeight: 44, justifyContent: "center", gap: 2, opacity: pressed ? 0.6 : 1 })}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: habitColor(row.color) }} />
            <Txt numberOfLines={1} color={done || row.restsToday ? "muted" : "ink"} style={{ flex: 1, textDecorationLine: done ? "line-through" : "none" }}>{name}</Txt>
          </View>
          <View style={{ height: 20, flexDirection: "row", alignItems: "center", gap: 4 }}>
            <View accessible accessibilityRole="image" accessibilityLabel={VISIBILITY_LABEL[row.visibility]}>
              <PhosphorIcon name={row.visibility === "private" ? "lock" : row.visibility === "public" ? "globe-simple" : "users"} size={14} color={colors.muted} />
            </View>
            <Txt v="small" color="muted" numberOfLines={1} style={{ flexShrink: 1 }}>{subtitle}</Txt>
            {row.frozenYesterday ? <Txt v="small" accessibilityLabel="Protector usado ayer">❄️</Txt> : null}
            {row.streak > 0 ? <Txt v="small" color="muted"><Txt v="mono" style={{ fontSize: 13 }}>{row.streak}</Txt>{row.frequency.type === "daily" ? " d" : " sem"}</Txt> : null}
            {group ? (
              <View accessible accessibilityRole="image" accessibilityLabel={`Grupo ${group.name}`} style={{ height: 20, maxWidth: 140, flexShrink: 1, flexDirection: "row", alignItems: "center", gap: 4, marginLeft: 4, paddingHorizontal: 8, borderRadius: 10, backgroundColor: colors.field }}>
                <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: habitColor(group.color) }} />
                <Txt v="smallMedium" numberOfLines={1} style={{ flexShrink: 1 }}>{group.name}</Txt>
              </View>
            ) : null}
          </View>
        </Pressable>
        {action}
      </View>
      {hasItems ? (
        <View style={{ paddingLeft: 40, paddingBottom: 8 }}>
          {row.items.map((item) => {
            const queued = queuedSteps.includes(item.id);
            const wantsPhoto = item.requiresPhoto && !item.checked;
            return (
              <Pressable
                key={item.id}
                accessibilityRole="checkbox"
                accessibilityState={locked ? { checked: item.checked, disabled: true } : { checked: item.checked }}
                accessibilityLabel={item.label}
                onPress={locked ? undefined : () => (queued ? act.dropPhoto(row, item.id) : wantsPhoto ? act.photo(row, item.id) : act.item(row, item.id, item.checked))}
                style={{ minHeight: 44, flexDirection: "row", alignItems: "center", gap: 12 }}
              >
                <CheckBox checked={item.checked} size={22} />
                <Txt color={item.checked ? "muted" : "ink"} style={{ flex: 1, textDecorationLine: item.checked ? "line-through" : "none" }}>{item.label}</Txt>
                {queued ? (
                  <Txt v="small" color="muted">{PHOTO_SAVED}</Txt>
                ) : wantsPhoto ? (
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 4, minHeight: 32, paddingHorizontal: 12, borderRadius: 16, backgroundColor: colors.accentSoft }}>
                    <PhosphorIcon name="camera" size={16} color={colors.accent} />
                    <Txt v="smallMedium" color="accent">Foto</Txt>
                  </View>
                ) : (
                  <Txt v="mono" color="muted">{item.checked ? item.time : "—"}</Txt>
                )}
              </Pressable>
            );
          })}
        </View>
      ) : null}
      {quantity ? <Quantity row={row} quantity={quantity} timeZone={timeZone} locked={locked} queuedSums={queuedSums} act={act} /> : null}
    </View>
  );
}

/** One tap = one sum; press and hold, or "⋯", opens today's sums. */
function Quantity({ row, quantity, timeZone, locked, queuedSums, act }: Pick<Props, "row" | "timeZone" | "locked" | "queuedSums" | "act"> & { quantity: NonNullable<TodayRow["quantity"]> }) {
  const { colors, radius, habitColor } = useTheme();
  const [open, setOpen] = useState(false);
  const { config, total, entries } = quantity;
  const label = progressLabel(total, config);
  const step = stepAmount(config);
  const stepText = formatAmount(step, config);
  const waiting = queuedSums.length;
  return (
    <View style={{ gap: 12, paddingLeft: 40, paddingBottom: 12 }}>
      <View style={{ minHeight: 48, flexDirection: "row", alignItems: "center", gap: 12 }}>
        <ProgressRing value={config.target > 0 ? (total / config.target) * 100 : 0} color={habitColor(row.color)} label={label} />
        <View accessibilityLiveRegion="polite" style={{ flex: 1 }}>
          <Txt v="mono" style={{ fontSize: 13 }}>{label}</Txt>
          {row.done || (config.target > 0 && total >= config.target) ? (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
              <PhosphorIcon name="check-circle" size={16} color={colors.accent} />
              <Txt v="small">Meta de hoy cumplida</Txt>
            </View>
          ) : null}
        </View>
      </View>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Sumar ${stepText}`}
          disabled={locked}
          onPress={() => act.add(row, step)}
          onLongPress={() => setOpen(true)}
          delayLongPress={500}
          style={({ pressed }) => ({ flex: 1, minHeight: 44, alignItems: "center", justifyContent: "center", borderRadius: radius.md, backgroundColor: pressed ? colors.accentHover : colors.accent, opacity: locked ? 0.5 : 1 })}
        >
          <Txt v="mono" color="onAccent">{`+${stepText}`}</Txt>
        </Pressable>
        <View style={{ borderWidth: 1, borderColor: colors.outlineStrong, borderRadius: radius.md }}>
          <IconButton icon="dots-three" size={24} label="Más opciones de cantidad" disabled={locked} onPress={() => setOpen(true)} />
        </View>
      </View>
      {open ? (
        <QuantitySheet
          open
          onClose={() => setOpen(false)}
          config={config}
          total={total}
          entries={entries.map((e) => ({ ...e, saved: !queuedSums.includes(e.id) }))}
          timeZone={timeZone}
          onAdd={(amount) => act.add(row, amount)}
          onRemove={(entryId) => act.remove(row, entryId)}
          messages={waiting > 0 ? [`${waiting} ${waiting === 1 ? "suma pendiente" : "sumas pendientes"} de guardar`] : []}
        />
      ) : null}
    </View>
  );
}

const data = ({ act: _, ...rest }: Props) => JSON.stringify(rest);
/** Compared by value: every sync brings new but equal objects, and equal rows must not draw again. */
export const HabitRow = memo(HabitRowView, (a, b) => a.act === b.act && data(a) === data(b));
