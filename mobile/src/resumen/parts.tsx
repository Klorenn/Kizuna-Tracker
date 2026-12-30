import type { ReactNode } from "react";
import { Pressable, View } from "react-native";
import { valueSizeClass } from "@/lib/value-size";
import { PhosphorIcon } from "../icons/svg";
import { useOpen } from "../nav/open-path";
import { useTheme } from "../theme/ThemeProvider";
import { Txt } from "../ui";

/** The shared formats write a long dash for "nothing to show"; the app's copy never does. */
export const noDash = (s: string) => s.replace(/—/g, "-");

/** A big mono figure, sized so it fits its column (the web's `valueSizeClass`); it wraps before it is cut. */
export function BigValue({ children }: { children: string | number }) {
  const size = typeof children === "string" ? Number(/\d+/.exec(valueSizeClass(children))?.[0]) : 28;
  return <Txt v="mono" style={{ fontSize: size, lineHeight: Math.round(size * 1.25), letterSpacing: size * -0.02 }}>{typeof children === "string" ? noDash(children) : children}</Txt>;
}

/** Label, big figure and last month's figure, for a row of totals. */
export function Stat({ label, value, caption }: { label: string; value: string | number; caption?: string }) {
  return (
    <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
      <Txt v="small" color="muted" numberOfLines={1}>{label}</Txt>
      <BigValue>{value}</BigValue>
      {caption ? <Txt v="small" color="muted" numberOfLines={1}>{noDash(caption)}</Txt> : null}
    </View>
  );
}

export const StatRow = ({ children }: { children: ReactNode }) => <View style={{ flexDirection: "row", gap: 12 }}>{children}</View>;

/** The figures at the top of a PROGRESO card. */
export const ProgressStats = ({ children }: { children: ReactNode }) => <View style={{ flexDirection: "row", gap: 12, padding: 16 }}>{children}</View>;

/** An icon and one or two lines (`muted` over `children`), without a tap. */
export function ProgressLineRow({ icon, muted, children, trailing }: { icon?: string; muted?: string; children: ReactNode; trailing?: ReactNode }) {
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 12 }}>
      {icon ? <PhosphorIcon name={icon} color={colors.ink} /> : null}
      <View style={{ flex: 1, minWidth: 0 }}>
        {muted ? <Txt v="small" color="muted">{muted}</Txt> : null}
        {typeof children === "string" ? <Txt>{children}</Txt> : children}
      </View>
      {trailing}
    </View>
  );
}

/** A 44 px row that opens a screen: text, a figure and the chevron. */
export function ProgressLink({ href, label, value }: { href: string; label: string; value?: string }) {
  const { colors } = useTheme();
  const open = useOpen();
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={value ? `${label}. ${value}` : label}
      onPress={() => open(href)}
      style={({ pressed }) => ({ minHeight: 44, flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 16, paddingVertical: 8, backgroundColor: pressed ? colors.field : "transparent" })}
    >
      <Txt numberOfLines={1} style={{ flex: 1 }}>{label}</Txt>
      {value ? <Txt v="mono" color="muted" style={{ fontSize: 13 }}>{value}</Txt> : null}
      <PhosphorIcon name="caret-right" size={18} color={colors.muted} />
    </Pressable>
  );
}

/** "Añadir registro de hoy" / "Editar registro de hoy", only when today has a check-in. */
export function TodayEntryLink({ href, logged, addLabel = "Añadir registro de hoy", editLabel = "Editar registro de hoy" }: { href: string; logged: boolean; addLabel?: string; editLabel?: string }) {
  const { colors } = useTheme();
  const open = useOpen();
  const label = logged ? editLabel : addLabel;
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={label}
      onPress={() => open(href)}
      style={({ pressed }) => ({ minHeight: 44, flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 16, paddingVertical: 8, backgroundColor: pressed ? colors.field : "transparent" })}
    >
      <PhosphorIcon name={logged ? "pencil-simple" : "plus"} color={colors.accent} />
      <Txt v="bodyMedium" color="accent" style={{ flex: 1 }}>{label}</Txt>
    </Pressable>
  );
}

/** "12 · Octubre: 9", mono, for the end of a row. */
export function NowBefore({ now, before }: { now: string | number; before: string }) {
  return (
    <Txt v="mono" style={{ fontSize: 13, flexShrink: 1, textAlign: "right" }}>
      {typeof now === "string" ? noDash(now) : now}
      <Txt v="mono" color="muted" style={{ fontSize: 13 }}>{` · ${noDash(before)}`}</Txt>
    </Txt>
  );
}

/** A section label with a plain note at the right ("kg", "vs. Octubre"): the web's SectionHeader action without a link. */
export function SideNote({ label, note, muted }: { label: string; note: string; muted?: boolean }) {
  return (
    <View style={{ minHeight: 24, flexDirection: "row", alignItems: "center", gap: 8 }}>
      <Txt v="section" color="muted" accessibilityRole="header" style={{ flex: 1 }}>{label}</Txt>
      <Txt v="section" color={muted ? "muted" : "accent"}>{note}</Txt>
    </View>
  );
}
