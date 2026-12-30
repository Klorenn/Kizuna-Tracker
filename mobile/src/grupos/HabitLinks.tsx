import { useState } from "react";
import { Pressable, View } from "react-native";
import { CONSENT_LINE, JOIN_ERRORS } from "@/components/groups/join/logic";
import { eligibleGroupHabits, eligibleOptsForReto } from "@/domain/group-habits";
import type { GroupHabitChoice, GroupRetoEntry, GroupRetoHabitChoice } from "@/lib/groups-contract";
import { useTheme } from "../theme/ThemeProvider";
import { Button, FieldNote, Txt } from "../ui";
import type { HabitOptions } from "./data";

function Radio({ selected, onSelect, title, note, nested = false }: { selected: boolean; onSelect: () => void; title: string; note?: string; nested?: boolean }) {
  const { colors } = useTheme();
  return (
    <Pressable accessibilityRole="radio" accessibilityLabel={title} accessibilityState={{ checked: selected }} onPress={onSelect} style={{ minHeight: 44, flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 8, paddingLeft: nested ? 32 : 0 }}>
      <View style={{ width: 24, height: 24, alignItems: "center", justifyContent: "center", borderRadius: 12, borderWidth: 1.5, borderColor: selected ? colors.accent : colors.outlineStrong }}>
        {selected ? <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: colors.accent }} /> : null}
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Txt v={selected ? "bodyMedium" : "body"}>{title}</Txt>
        {note ? <Txt v="small" color="muted">{note}</Txt> : null}
      </View>
    </Pressable>
  );
}

/** "Crear «<reto>»" (the default) or "Usar uno de mis hábitos" with the list; without habits only "Crear" is offered. */
export function HabitChoice({ commitmentName, habits, value, onChange }: { commitmentName: string; habits: { id: string; name: string }[]; value: GroupHabitChoice; onChange: (v: GroupHabitChoice) => void }) {
  const { colors, radius } = useTheme();
  const own = value.kind === "habit";
  const ownId = own ? value.habitId : "";
  return (
    <View style={{ borderRadius: radius.lg, borderWidth: 1, borderColor: colors.line, paddingHorizontal: 16 }}>
      <View accessibilityRole="radiogroup" accessibilityLabel="Tu hábito para este grupo">
        <Radio selected={!own} onSelect={() => onChange({ kind: "create" })} title={`Crear «${commitmentName.trim() || "el reto"}»`} note="Se crea un hábito nuevo con el reto del grupo." />
        {habits.length > 0 ? (
          <View style={{ borderTopWidth: 1, borderTopColor: colors.line }}>
            <Radio selected={own} onSelect={() => onChange({ kind: "habit", habitId: ownId })} title="Usar uno de mis hábitos" />
          </View>
        ) : null}
      </View>
      {own ? (
        <View accessibilityRole="radiogroup" accessibilityLabel="Tus hábitos">
          {habits.map((h) => <Radio key={h.id} nested selected={h.id === ownId} onSelect={() => onChange({ kind: "habit", habitId: h.id })} title={h.name} />)}
        </View>
      ) : null}
    </View>
  );
}

/**
 * One habit for each reto, the consent line and the button: joining (by link or from Explorar) and linking a new reto. A
 * habit chosen for one reto is not offered for another.
 */
export function HabitLinks({ retos, options, submit, pending, error, onSubmit }: {
  retos: GroupRetoEntry[]; options: Pick<HabitOptions, "candidates" | "linkedIds">; submit: string; pending: boolean; error: string | null; onSubmit: (links: GroupRetoHabitChoice[]) => void;
}) {
  const [chosen, setChosen] = useState<Record<string, GroupHabitChoice>>({});
  const [missing, setMissing] = useState(false);
  const links = retos.map((r): GroupRetoHabitChoice => ({ retoId: r.id, habit: chosen[r.id] ?? { kind: "create" } }));
  const picked = links.flatMap((l) => (l.habit.kind === "habit" && l.habit.habitId ? [l] : []));
  return (
    <View style={{ alignSelf: "stretch", gap: 16 }}>
      {retos.map((reto, i) => {
        const taken = picked.filter((l) => l.retoId !== reto.id).map((l) => (l.habit as { habitId: string }).habitId);
        return (
          <View key={reto.id} style={{ gap: 8 }}>
            <Txt v="small">{retos.length > 1 ? `Tu hábito para «${reto.name}»` : "Tu hábito para este grupo"}</Txt>
            <HabitChoice
              commitmentName={reto.name}
              habits={eligibleGroupHabits(options.candidates, new Set([...options.linkedIds, ...taken]), eligibleOptsForReto(reto))}
              value={links[i].habit}
              onChange={(habit) => {
                setMissing(false);
                setChosen((c) => ({ ...c, [reto.id]: habit }));
              }}
            />
          </View>
        );
      })}
      <Txt v="small" color="muted">{CONSENT_LINE}</Txt>
      <FieldNote error={missing ? JOIN_ERRORS.habit : error} />
      <Button
        label={submit}
        pending={pending}
        onPress={() => {
          const incomplete = links.some((l) => l.habit.kind === "habit" && !l.habit.habitId);
          setMissing(incomplete);
          if (!incomplete) onSubmit(links);
        }}
      />
    </View>
  );
}
