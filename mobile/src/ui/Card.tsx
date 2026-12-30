import { Fragment, type ReactNode } from "react";
import { Pressable, View, type StyleProp, type ViewStyle } from "react-native";
import { PhosphorIcon } from "../icons/svg";
import { useTheme } from "../theme/ThemeProvider";
import { Txt } from "./Txt";

/** Surface with a hairline (radius 15). `bar` adds the 3 px left bar in that color; `pad` pads the content 16. */
export function Card({ children, bar, pad = false, onPress, label, style }: { children: ReactNode; bar?: string; pad?: boolean; onPress?: () => void; label?: string; style?: StyleProp<ViewStyle> }) {
  const { colors, radius, glass } = useTheme();
  const box: ViewStyle = { overflow: "hidden", borderRadius: radius.lg, borderWidth: 1, borderColor: colors.line, backgroundColor: glass.surface };
  const inner = (
    <>
      {bar ? <View style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: 3, backgroundColor: bar }} /> : null}
      {children}
    </>
  );
  const padding = pad ? { padding: 16, gap: 12 } : null;
  if (!onPress) return <View style={[box, padding, style]}>{inner}</View>;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => [box, padding, pressed && { backgroundColor: colors.field }, style]}>
      {inner}
    </Pressable>
  );
}

export type ListRowProps = {
  /** a Phosphor name, or any element */
  icon?: ReactNode;
  label: ReactNode;
  hint?: ReactNode;
  value?: ReactNode;
  mono?: boolean;
  trailing?: ReactNode;
  chevron?: boolean;
  tone?: "default" | "danger";
  onPress?: () => void;
  disabled?: boolean;
  accessibilityLabel?: string;
};

/** One row of a grouped list: icon, label (+ hint), value, chevron. Pressable with `onPress`. */
export function ListRow({ icon, label, hint, value, mono, trailing, chevron, tone, onPress, disabled, accessibilityLabel }: ListRowProps) {
  const { colors } = useTheme();
  const danger = tone === "danger";
  const content = (
    <>
      {icon ? (
        <View style={{ minWidth: 20, alignItems: "center" }}>{typeof icon === "string" ? <PhosphorIcon name={icon} color={danger ? colors.alertText : colors.ink} /> : icon}</View>
      ) : null}
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        {typeof label === "string" ? <Txt v={danger ? "bodyMedium" : "body"} color={danger ? "alertText" : "ink"}>{label}</Txt> : label}
        {typeof hint === "string" ? <Txt v="small" color="muted">{hint}</Txt> : hint}
      </View>
      {typeof value === "string" || typeof value === "number" ? (
        <Txt v={mono ? "mono" : "body"} color="muted" numberOfLines={1} style={{ maxWidth: "58%", flexShrink: 1, textAlign: "right" }}>{value}</Txt>
      ) : value}
      {trailing}
      {chevron ? <PhosphorIcon name="caret-right" size={18} color={colors.muted} /> : null}
    </>
  );
  const row: ViewStyle = { minHeight: 52, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 12 };
  if (!onPress) return <View style={row}>{content}</View>;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel} accessibilityState={{ disabled }} disabled={disabled} onPress={onPress} style={({ pressed }) => [row, { opacity: disabled ? 0.5 : 1 }, pressed && { backgroundColor: colors.field }]}>
      {content}
    </Pressable>
  );
}

/** Flattens fragments and drops empty children, so every visible row gets its hairline. */
function rows(children: ReactNode): ReactNode[] {
  if (children === null || children === undefined || typeof children === "boolean") return [];
  if (Array.isArray(children)) return children.flatMap(rows);
  if (typeof children === "object" && "type" in children && children.type === Fragment) return rows((children.props as { children?: ReactNode }).children);
  return [children];
}

/** A card of rows with a hairline between them. */
export function ListCard({ children }: { children: ReactNode }) {
  const { colors } = useTheme();
  return (
    <Card>
      {rows(children).map((row, i) => (
        <View key={(row as { key?: string | null }).key ?? i} style={i > 0 ? { borderTopWidth: 1, borderTopColor: colors.line } : null}>
          {row}
        </View>
      ))}
    </Card>
  );
}

/** Label of a section with an optional action on the right. */
export function SectionHeader({ label, action, onAction }: { label: string; action?: string; onAction?: () => void }) {
  return (
    <View style={{ minHeight: 24, flexDirection: "row", alignItems: "center", gap: 8 }}>
      <Txt v="section" color="muted" accessibilityRole="header" style={{ flex: 1 }}>{label}</Txt>
      {action && onAction ? (
        <Pressable accessibilityRole="button" accessibilityLabel={action} hitSlop={12} onPress={onAction}>
          <Txt v="section" color="accent">{action}</Txt>
        </Pressable>
      ) : null}
    </View>
  );
}

/** Section label, rows on one card, optional footnote. */
export function ListSection({ label, footer, children }: { label: string; footer?: ReactNode; children: ReactNode }) {
  return (
    <View style={{ gap: 8 }}>
      <SectionHeader label={label} />
      <ListCard>{children}</ListCard>
      {typeof footer === "string" ? <Txt v="small" color="muted">{footer}</Txt> : footer}
    </View>
  );
}
