import { useState, type ReactNode } from "react";
import { Pressable, View } from "react-native";
import { startLabel } from "@/domain/habit-start";
import { PRESETS, presetDraft, type PresetKey } from "@/domain/presets";
import { QUICK_START_PRESETS } from "@/lib/first-day";
import { FIRST_RUN_DISMISSED_KEY, type FirstRunStep } from "@/lib/first-run";
import { moveInList, movedAnnouncement, type OrderItem } from "@/lib/habit-order";
import { actions } from "../api/actions";
import { useAction } from "../api/use-action";
import { useFlag } from "../data/device-flags";
import { PhosphorIcon } from "../icons/svg";
import { useOpen } from "../nav/open-path";
import { useTheme } from "../theme/ThemeProvider";
import { Button, Card, Chip, ChipRow, FieldNote, IconButton, ListCard, ListRow, SectionHeader, TextButton, Txt } from "../ui";
import type { ScheduledHabit } from "./extras";

/** Empty Hoy: one tap on a preset creates the habit. */
export function QuickStart() {
  const open = useOpen();
  const { colors } = useTheme();
  const create = useAction();
  const pick = (key: PresetKey) => void create.run(() => actions.habitos.createHabit(presetDraft(key)));
  return (
    <>
      <Card pad>
        <View style={{ gap: 4 }}>
          <Txt v="subtitle" accessibilityRole="header">Elige tu primer hábito</Txt>
          <Txt color="muted">Un toque y listo. Algo pequeño basta para empezar.</Txt>
        </View>
        <ChipRow>
          {QUICK_START_PRESETS.map((key) => <Chip key={key} label={PRESETS[key].name} disabled={create.pending} onPress={() => pick(key)} />)}
        </ChipRow>
        {create.pending ? <Txt v="small" color="muted" accessibilityLiveRegion="polite">Creando tu hábito</Txt> : null}
        <FieldNote error={create.error} />
        <Button label="Crear el mío" icon="plus" variant="secondary" onPress={() => open("/habitos/nuevo")} />
      </Card>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <PhosphorIcon name="camera" color={colors.muted} />
        <Txt v="small" color="muted" style={{ flex: 1 }}>Los hábitos de gimnasio piden una foto en vivo como prueba.</Txt>
      </View>
    </>
  );
}

/** "Empieza con Kizuna": hidden when every step is done or dismissed on this phone. */
export function FirstRunCard({ steps }: { steps: FirstRunStep[] }) {
  const open = useOpen();
  const { colors } = useTheme();
  const [dismissed, dismiss] = useFlag(FIRST_RUN_DISMISSED_KEY);
  if (dismissed || steps.every((s) => s.done)) return null;
  return (
    <Card style={{ paddingLeft: 16, paddingRight: 4, paddingTop: 8, paddingBottom: 12 }}>
      <View style={{ flexDirection: "row", alignItems: "center" }}>
        <View style={{ flex: 1 }}>
          <Txt v="subtitle">Empieza con Kizuna</Txt>
          <Txt v="small" color="muted">{`${steps.filter((s) => s.done).length} de ${steps.length} listos`}</Txt>
        </View>
        <IconButton icon="x" label="Ocultar" onPress={dismiss} />
      </View>
      {steps.map((s) => (
        <Pressable key={s.key} accessibilityRole="button" accessibilityLabel={s.done ? `${s.label} (hecho)` : s.label} disabled={s.done} onPress={() => open(s.href.split("#")[0])} style={{ minHeight: 44, flexDirection: "row", alignItems: "center", gap: 12 }}>
          <PhosphorIcon name={s.done ? "check-circle" : "circle"} weight={s.done ? "fill" : "light"} color={s.done ? colors.accent : colors.muted} />
          <Txt color={s.done ? "muted" : "ink"} style={s.done ? { textDecorationLine: "line-through" } : null}>{s.label}</Txt>
        </Pressable>
      ))}
    </Card>
  );
}

/** Habits created with a future start day. Each row opens its editor. */
export function ScheduledHabits({ habits, today }: { habits: ScheduledHabit[]; today: string }) {
  const open = useOpen();
  if (habits.length === 0) return null;
  return (
    <View style={{ gap: 8 }}>
      <SectionHeader label="Programados" />
      <ListCard>
        {habits.map((h) => <ListRow key={h.id} icon={h.icon} label={h.name} hint={startLabel(h.starts_on, today)} chevron onPress={() => open(`/habitos/${h.id}/editar`)} />)}
      </ListCard>
    </View>
  );
}

/** The habit rows with an "Ordenar" mode: "Subir" / "Bajar" per habit, moved at once and put back when the save fails. */
export function OrderableHabits({ items, children }: { items: OrderItem[]; children: ReactNode }) {
  const { colors } = useTheme();
  const save = useAction();
  const [list, setList] = useState<OrderItem[] | null>(null);
  const [said, setSaid] = useState("");
  if (items.length < 2) return <>{children}</>;
  const move = async (id: string, dir: "up" | "down") => {
    if (!list || save.pending) return;
    const next = moveInList(list, id, dir);
    if (next === list) return;
    setList(next);
    setSaid(movedAnnouncement(next, id));
    if (!(await save.run(() => actions.habitos.moveHabit(id, dir)))) setList(list);
  };
  return (
    <>
      {list
        ? list.map((h, i) => (
            <View key={h.id} style={{ minHeight: 56, flexDirection: "row", alignItems: "center", gap: 8, borderTopWidth: i ? 1 : 0, borderTopColor: colors.line }}>
              <Txt v="mono" color="muted" style={{ width: 24 }}>{i + 1}</Txt>
              <Txt numberOfLines={1} style={{ flex: 1 }}>{h.name}</Txt>
              <IconButton icon="arrow-up" label={`Subir ${h.name}`} disabled={i === 0 || save.pending} onPress={() => void move(h.id, "up")} />
              <IconButton icon="arrow-down" label={`Bajar ${h.name}`} disabled={i === list.length - 1 || save.pending} onPress={() => void move(h.id, "down")} />
            </View>
          ))
        : children}
      {said ? <View accessible accessibilityLiveRegion="polite" accessibilityLabel={said} /> : null}
      <FieldNote error={save.error} />
      <View style={{ alignItems: "flex-end", borderTopWidth: 1, borderTopColor: colors.line }}>
        <TextButton label={list ? "Listo" : "Ordenar"} trailing={<PhosphorIcon name="arrows-down-up" size={16} color={colors.accent} />} onPress={() => { setSaid(""); save.setError(null); setList(list ? null : items); }} />
      </View>
    </>
  );
}
