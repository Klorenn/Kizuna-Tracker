import { Pressable, View } from "react-native";
import type { ReactNode } from "react";
import { toGroupIcon } from "@/components/groups/list/format";
import { avatarUrl } from "@/lib/avatar";
import type { GroupPerson } from "@/lib/groups-contract";
import { HabitIcon } from "../habits/HabitIcon";
import { PhosphorIcon } from "../icons/svg";
import { useOpen } from "../nav/open-path";
import { useTheme } from "../theme/ThemeProvider";
import { Avatar, Card, Toggle, Txt, type TxtProps } from "../ui";
import { useTint } from "./tint";

/** Numbers inside a sentence, in the mono face. */
export const Mono = ({ children }: { children: ReactNode }) => <Txt v="mono">{children}</Txt>;
/** Text with its numbers in the mono face. */
export function NumText({ children, ...props }: TxtProps & { children: string }) {
  return <Txt {...props}>{children.split(/(\d+)/).map((part, i) => (i % 2 ? <Txt key={i} v={props.v === "small" ? "monoSmall" : "mono"} color={props.color}>{part}</Txt> : part))}</Txt>;
}

/** The group's icon on its identity color. */
export function GroupIconTile({ icon, color, large = false }: { icon: string; color: string; large?: boolean }) {
  const { soft } = useTint(color);
  const size = large ? 56 : 44;
  return (
    <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center", borderRadius: size / 2, backgroundColor: soft }}>
      <HabitIcon name={toGroupIcon(icon)} size={large ? 28 : 22} />
    </View>
  );
}

/** Icon and word in a pill ("Cumplió"): on the group's color when it is good news, neutral otherwise. */
export function Pill({ icon, label, tint }: { icon: string; label: string; tint?: string }) {
  const { colors } = useTheme();
  return (
    <View style={{ height: 24, flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 8, borderRadius: 12, backgroundColor: tint ?? colors.field }}>
      <PhosphorIcon name={icon} size={14} color={colors.ink} />
      <Txt v="smallMedium">{label}</Txt>
    </View>
  );
}

/** A person: avatar (opens the photo) and name, "Tú", @usuario and an optional third line, which open their profile. */
export function PersonLink({ person, you = false, detail }: { person: GroupPerson; you?: boolean; detail?: string }) {
  const { colors } = useTheme();
  const open = useOpen();
  return (
    <View style={{ flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: 12 }}>
      <Avatar name={person.displayName} src={avatarUrl(person.avatarPath)} preset={person.avatarPreset} />
      <Pressable accessibilityRole="link" accessibilityLabel={[person.displayName, you ? "Tú" : null, `@${person.username}`, detail].filter(Boolean).join(", ")} onPress={() => open(`/u/${person.username}`)} style={{ flex: 1, minWidth: 0, minHeight: 44, justifyContent: "center", gap: 2 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <Txt v="bodyMedium" numberOfLines={1} style={{ flexShrink: 1 }}>{person.displayName}</Txt>
          {you ? <View style={{ paddingHorizontal: 8, borderRadius: 10, backgroundColor: colors.field }}><Txt v="smallMedium">Tú</Txt></View> : null}
        </View>
        <Txt v="monoSmall" color="muted" numberOfLines={1}>{`@${person.username}`}</Txt>
        {detail ? <Txt v="small" color="muted">{detail}</Txt> : null}
      </Pressable>
    </View>
  );
}

/** One row of a card of rows: a hairline above every one but the first. */
export function Row({ first, children, style }: { first: boolean; children: ReactNode; style?: object }) {
  const { colors } = useTheme();
  return <View style={[{ gap: 8, paddingHorizontal: 16, paddingVertical: 12, borderTopWidth: first ? 0 : 1, borderTopColor: colors.line }, style]}>{children}</View>;
}
/** A card of rows from a list. */
export const Rows = <T,>({ items, id, children }: { items: readonly T[]; id: (item: T) => string; children: (item: T) => ReactNode }) => (
  <Card>{items.map((item, i) => <Row key={id(item)} first={i === 0}>{children(item)}</Row>)}</Card>
);

export function Stepper({ label, value, min, max, format, onChange, disabled = false }: { label: string; value: number; min: number; max: number; format?: (n: number) => string; onChange: (n: number) => void; disabled?: boolean }) {
  const { colors } = useTheme();
  const button = (icon: string, name: string, to: number, off: boolean) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${name}: ${label}`}
      accessibilityState={{ disabled: off }}
      disabled={off}
      onPress={() => onChange(to)}
      style={({ pressed }) => ({ width: 44, height: 44, alignItems: "center", justifyContent: "center", borderRadius: 22, borderWidth: 1, borderColor: colors.outlineStrong, backgroundColor: pressed ? colors.field : colors.surface, opacity: off ? 0.4 : 1 })}
    >
      <PhosphorIcon name={icon} color={colors.ink} />
    </Pressable>
  );
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
      <Txt style={{ flex: 1 }}>{label}</Txt>
      {button("minus", "Menos", value - 1, disabled || value <= min)}
      <Txt v={format ? "body" : "mono"} center accessibilityLiveRegion="polite" style={{ minWidth: 16 }}>{format ? format(value) : value}</Txt>
      {button("plus", "Más", value + 1, disabled || value >= max)}
    </View>
  );
}

export function ToggleRow({ label, checked, onChange, disabled }: { label: string; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
      <Txt style={{ flex: 1 }}>{label}</Txt>
      <Toggle checked={checked} onChange={onChange} label={label} disabled={disabled} />
    </View>
  );
}
