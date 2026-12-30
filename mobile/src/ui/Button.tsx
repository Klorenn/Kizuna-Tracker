import type { ReactNode } from "react";
import { ActivityIndicator, Pressable, View, type PressableProps, type StyleProp, type ViewStyle } from "react-native";
import { PhosphorIcon } from "../icons/svg";
import { useTheme } from "../theme/ThemeProvider";
import { Txt } from "./Txt";

type Variant = "primary" | "secondary" | "ghost" | "danger";

type ButtonProps = Omit<PressableProps, "children" | "style"> & {
  /** the text; also the accessible name */
  label: string;
  variant?: Variant;
  icon?: string;
  /** shows a spinner and blocks taps */
  pending?: boolean;
  /** 44 px high and only as wide as its text */
  small?: boolean;
  style?: StyleProp<ViewStyle>;
};

/** 48 px, full width by default. */
export function Button({ label, variant = "primary", icon, pending = false, small = false, disabled, style, ...props }: ButtonProps) {
  const { colors, radius, glass } = useTheme();
  const off = Boolean(disabled) && !pending;
  const text = off ? "muted" : variant === "primary" ? "onAccent" : variant === "secondary" ? "ink" : variant === "danger" ? "alertText" : "accent";
  const bg = off ? colors.inkSoft : variant === "primary" ? glass.accent : variant === "secondary" ? glass.surface : "transparent";
  const pressed = variant === "primary" ? colors.accentHover : variant === "secondary" ? colors.field : variant === "danger" ? colors.alertSoft : colors.accentSoft;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: Boolean(disabled) || pending, busy: pending }}
      disabled={Boolean(disabled) || pending}
      style={(s) => [
        {
          minHeight: small ? 44 : 48,
          alignSelf: small ? "flex-start" : "stretch",
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "center",
          gap: 8,
          paddingHorizontal: small ? 14 : 20,
          paddingVertical: 8,
          borderRadius: radius.md,
          borderWidth: 1,
          borderColor: variant === "secondary" && !off ? colors.outlineStrong : "transparent",
          backgroundColor: s.pressed && !off ? pressed : bg,
        },
        style,
      ]}
      {...props}
    >
      {pending ? <ActivityIndicator size="small" color={colors[text]} /> : icon ? <PhosphorIcon name={icon} size={20} color={colors[text]} /> : null}
      <Txt v="bodyMedium" color={text} style={{ flexShrink: 1, textAlign: "center" }}>
        {label}
      </Txt>
    </Pressable>
  );
}

/** 44 px touch target around a 20 px icon. `badge` draws the unread dot. */
export function IconButton({ icon, label, onPress, badge, color = "ink", weight = "light", disabled, size = 20 }: {
  icon: string; label: string; onPress?: () => void; badge?: boolean; color?: "ink" | "muted" | "accent" | "alertText" | "onMedia"; weight?: "light" | "bold" | "fill" | "regular"; disabled?: boolean; size?: number;
}) {
  const { colors, radius } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => ({ width: 44, height: 44, alignItems: "center", justifyContent: "center", borderRadius: radius.md, opacity: disabled ? 0.4 : 1, backgroundColor: pressed ? colors.field : "transparent" })}
    >
      <PhosphorIcon name={icon} size={size} color={colors[color]} weight={weight} />
      {badge ? <View style={{ position: "absolute", top: 10, right: 11, width: 8, height: 8, borderRadius: 4, backgroundColor: colors.alert }} /> : null}
    </Pressable>
  );
}

/** Text that acts ("Ver todo", "Editar"), 44 px high. */
export function TextButton({ label, onPress, color = "accent", disabled, trailing }: { label: string; onPress: () => void; color?: "accent" | "muted" | "alertText" | "ink"; disabled?: boolean; trailing?: ReactNode }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={onPress} style={({ pressed }) => ({ minHeight: 44, flexDirection: "row", gap: 6, alignItems: "center", opacity: disabled ? 0.4 : pressed ? 0.6 : 1 })}>
      <Txt v="smallMedium" color={color}>{label}</Txt>
      {trailing}
    </Pressable>
  );
}
