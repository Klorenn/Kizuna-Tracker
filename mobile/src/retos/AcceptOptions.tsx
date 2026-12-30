import { View } from "react-native";
import type { IconKey } from "@/domain/presets";
import { CREATE_NEW } from "@/lib/challenge-accept";
import { PhosphorIcon } from "../icons/svg";
import { useTheme } from "../theme/ThemeProvider";
import { FieldNote, Txt } from "../ui";
import { Radio } from "./parts";

export type AcceptHabit = { id: string; name: string; requiresPhoto: boolean };

/** Icon before the habit, the existing summary after it, and one extra line: kind of record · Con foto. */
export function ProposalHabitLines({ icon, name, summary, kind, requiresPhoto }: { icon: IconKey; name: string; summary: string; kind: string; requiresPhoto: boolean }) {
  const { colors } = useTheme();
  return (
    <>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
        <PhosphorIcon name={icon} size={16} color={colors.ink} />
        <Txt v="small" color="muted" numberOfLines={1} style={{ flex: 1 }}>{`${name} · ${summary}`}</Txt>
      </View>
      <Txt v="small" color="muted">{kind + (requiresPhoto ? " · Con foto" : "")}</Txt>
    </>
  );
}

/** Body of "Elige tu hábito": "Crear «…»" first (unless a same-name habit exists), then "Mis hábitos". */
export function AcceptOptions({ otherName, proposedName, createSubline, createSimple, habits, canCreate, sourceReadable = true, selected, onSelect }: {
  otherName: string;
  proposedName: string;
  createSubline: string;
  createSimple: boolean;
  habits: AcceptHabit[];
  canCreate: boolean;
  /** false when the proposer habit could not be read: no "Crear", own habits only. */
  sourceReadable?: boolean;
  selected: string;
  onSelect: (value: string) => void;
}) {
  const { colors, radius } = useTheme();
  if (!sourceReadable && habits.length === 0) return <FieldNote error="No pudimos cargar el hábito de este reto. Inténtalo de nuevo en unos minutos." />;
  return (
    <>
      {sourceReadable ? <Txt color="muted">{`${otherName} compite con «${proposedName}». Elige con cuál participas tú.`}</Txt> : null}
      <View accessibilityRole="radiogroup" accessibilityLabel="Tu hábito" style={{ paddingHorizontal: 16, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.line }}>
        {canCreate ? (
          <Radio
            selected={selected === CREATE_NEW}
            onSelect={() => onSelect(CREATE_NEW)}
            title={`Crear «${proposedName}»`}
            note={createSimple ? [createSubline, "Se creará como hábito de solo marcar."] : [createSubline]}
          />
        ) : null}
        {habits.length > 0 ? (
          <>
            <View style={{ paddingTop: 12, borderTopWidth: canCreate ? 1 : 0, borderTopColor: colors.line }}>
              <Txt v="section" color="muted">Mis hábitos</Txt>
            </View>
            {habits.map((h) => <Radio key={h.id} selected={selected === h.id} onSelect={() => onSelect(h.id)} title={h.name} />)}
          </>
        ) : null}
      </View>
    </>
  );
}
