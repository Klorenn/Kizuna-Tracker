import type { ReactNode } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { PhosphorIcon } from "../icons/svg";
import { useTheme } from "../theme/ThemeProvider";
import { Txt } from "./Txt";

/** Rounded choice, 44 px. */
export function Chip({ label, selected = false, onPress, icon, disabled }: { label: string; selected?: boolean; onPress?: () => void; icon?: ReactNode; disabled?: boolean }) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => ({ minHeight: 44, flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 12, borderRadius: 999, borderWidth: 1.5, borderColor: selected ? colors.accent : "transparent", backgroundColor: selected ? colors.accentSoft : colors.field, opacity: disabled ? 0.5 : pressed ? 0.7 : 1 })}
    >
      {typeof icon === "string" ? <PhosphorIcon name={icon} size={18} color={selected ? colors.accent : colors.ink} /> : icon}
      <Txt v="smallMedium" color={selected ? "accent" : "ink"}>{label}</Txt>
    </Pressable>
  );
}

/** Chips that wrap; `scroll` puts them on one row that scrolls sideways. */
export function ChipRow({ children, scroll = false }: { children: ReactNode; scroll?: boolean }) {
  if (scroll) return <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 8 }}>{children}</ScrollView>;
  return <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>{children}</View>;
}

export function Segmented<T extends string>({ label, options, value, onChange, fit = "equal" }: { label: string; options: readonly { value: T; label: string }[]; value: T; onChange: (v: T) => void; fit?: "equal" | "content" }) {
  const { colors, radius } = useTheme();
  const items = options.map((o) => {
    const on = o.value === value;
    return (
      <Pressable
        key={o.value}
        accessibilityRole="radio"
        accessibilityLabel={o.label}
        accessibilityState={{ checked: on }}
        onPress={() => onChange(o.value)}
        style={{ minHeight: 44, flex: fit === "equal" ? 1 : undefined, alignItems: "center", justifyContent: "center", paddingHorizontal: 10, borderRadius: radius.md, backgroundColor: on ? colors.raised : "transparent", elevation: on ? 1 : 0 }}
      >
        <Txt v="smallMedium" color={on ? "ink" : "muted"} numberOfLines={1} style={{ fontSize: 14 }}>{o.label}</Txt>
      </Pressable>
    );
  });
  const box = { flexDirection: "row", gap: 4, padding: 4, borderRadius: radius.md, backgroundColor: colors.field } as const;
  if (fit === "content") return <ScrollView horizontal accessibilityRole="radiogroup" accessibilityLabel={label} showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, borderRadius: radius.md }} contentContainerStyle={[box, { flexGrow: 1 }]}>{items}</ScrollView>;
  return <View accessibilityRole="radiogroup" accessibilityLabel={label} style={box}>{items}</View>;
}

/** 51 x 31 switch in a 44 px target. */
export function Toggle({ checked, onChange, label, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }) {
  const { colors } = useTheme();
  return (
    <Pressable accessibilityRole="switch" accessibilityLabel={label} accessibilityState={{ checked, disabled }} disabled={disabled} onPress={() => onChange(!checked)} style={{ height: 44, justifyContent: "center", opacity: disabled ? 0.4 : 1 }}>
      <View style={{ width: 51, height: 31, borderRadius: 16, backgroundColor: checked ? colors.accent : colors.outlineStrong }}>
        <View style={{ position: "absolute", top: 2, left: checked ? 22 : 2, width: 27, height: 27, borderRadius: 14, backgroundColor: checked ? colors.onAccent : colors.knob }} />
      </View>
    </Pressable>
  );
}

/** The 22 px box alone. */
export function CheckBox({ checked, size = 22 }: { checked: boolean; size?: number }) {
  const { colors, radius } = useTheme();
  return (
    <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center", borderRadius: radius.sm, borderWidth: checked ? 0 : 1, borderColor: colors.outlineStrong, backgroundColor: checked ? colors.accent : colors.surface }}>
      {checked ? <PhosphorIcon name="check" size={16} weight="bold" color={colors.onAccent} /> : null}
    </View>
  );
}

/** Box and label on a 44 px row. */
export function Checkbox({ checked, onChange, label, accessibilityLabel, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: ReactNode; accessibilityLabel?: string; disabled?: boolean }) {
  return (
    <Pressable accessibilityRole="checkbox" accessibilityLabel={accessibilityLabel ?? (typeof label === "string" ? label : undefined)} accessibilityState={{ checked, disabled }} disabled={disabled} onPress={() => onChange(!checked)} style={{ minHeight: 44, flexDirection: "row", alignItems: "center", gap: 12, opacity: disabled ? 0.5 : 1 }}>
      <CheckBox checked={checked} />
      {typeof label === "string" ? <Txt style={{ flex: 1 }}>{label}</Txt> : <View style={{ flex: 1 }}>{label}</View>}
    </Pressable>
  );
}
