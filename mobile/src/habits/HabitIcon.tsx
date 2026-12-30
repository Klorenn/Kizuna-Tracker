import { View } from "react-native";
import { ICON_LABEL, VISIBILITY_LABEL } from "@/components/habit-labels";
import type { IconKey, Visibility } from "@/domain/presets";
import { PhosphorIcon } from "../icons/svg";
import type { Theme } from "../theme/theme";
import { useTheme } from "../theme/ThemeProvider";

export { ICON_LABEL, VISIBILITY_LABEL };

/** The icon of a habit, by its stored key (the target for an unknown one). Ink unless `color`. */
export function HabitIcon({ name, size = 20, color }: { name: IconKey | (string & {}); size?: number; color?: string }) {
  const { colors } = useTheme();
  return <PhosphorIcon name={name} size={size} color={color ?? colors.ink} />;
}

/** The soft tone of a habit color (the web's --habit-soft). */
export const habitSoft = (theme: Theme, key: string | null | undefined): string => `${theme.habitColor(key)}${theme.isDark ? "3d" : "29"}`;

/** Identity tile: soft fill and hairline in the habit color, icon in ink. */
export function HabitTile({ icon, color, size = 40 }: { icon: string; color: string | null | undefined; size?: number }) {
  const theme = useTheme();
  return (
    <View importantForAccessibility="no-hide-descendants" style={{ width: size, height: size, alignItems: "center", justifyContent: "center", borderRadius: theme.radius.md, borderWidth: 1.5, borderColor: theme.habitColor(color), backgroundColor: habitSoft(theme, color) }}>
      <HabitIcon name={icon} size={size / 2} />
    </View>
  );
}

/** 14 px: lock = solo yo, users = amigos, globe = público. */
export function VisibilityIcon({ value, size = 14 }: { value: Visibility; size?: number }) {
  const { colors } = useTheme();
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={VISIBILITY_LABEL[value]}>
      <PhosphorIcon name={value === "private" ? "lock" : value === "public" ? "globe-simple" : "users"} size={size} color={colors.muted} />
    </View>
  );
}
