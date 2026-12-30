import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useRef, useState, type ReactNode } from "react";
import { Pressable, View } from "react-native";
import { FRESH_MS } from "../data/query-client";
import type { Saved } from "../data/use-saved";
import { PhosphorIcon } from "../icons/svg";
import { routeFor } from "../nav/routes";
import { useTheme } from "../theme/ThemeProvider";
import { Button, EmptyState, IconButton, Sheet, Txt } from "../ui";

/** The web's `router.replace`: back to a screen that is already below this one, or in place of this one when it is not. */
export function useGoTo(): (path: string) => void {
  const router = useRouter();
  return useCallback(
    (path) => {
      const href = routeFor(path);
      if (href) router.dismissTo(href as never);
    },
    [router],
  );
}

/** A screen below another stays mounted: coming back to it reads again when its copy is not fresh. */
export function useRefreshOnFocus(saved: Saved<unknown>) {
  const latest = useRef(saved);
  latest.current = saved;
  useFocusEffect(
    useCallback(() => {
      const s = latest.current;
      if (s.savedAt !== null && !s.refreshing && Date.now() - s.savedAt > FRESH_MS) void s.refresh();
    }, []),
  );
}

/** Section label with a plain note on the right ("Cierra dom 23:59", a count). */
export function SectionNote({ label, note }: { label: string; note?: string | null }) {
  return (
    <View style={{ minHeight: 24, flexDirection: "row", alignItems: "center", gap: 8 }}>
      <Txt v="section" color="muted" accessibilityRole="header" style={{ flex: 1 }}>{label}</Txt>
      {note ? <Txt v="section" color="muted">{note}</Txt> : null}
    </View>
  );
}

export const Section = ({ label, note, children }: { label: string; note?: string | null; children: ReactNode }) => (
  <View style={{ gap: 12 }}>
    <SectionNote label={label} note={note} />
    {children}
  </View>
);

export function ChallengeGone() {
  const goTo = useGoTo();
  return <EmptyState title="Este reto ya no existe" body="Lo eliminaron o el enlace está mal." action={<Button small label="Ver mis retos" style={{ alignSelf: "center" }} onPress={() => goTo("/retos")} />} />;
}

/** One choice of a radio list. */
export function Radio({ selected, onSelect, title, note }: { selected: boolean; onSelect: () => void; title: string; note?: string[] }) {
  const { colors } = useTheme();
  return (
    <Pressable accessibilityRole="radio" accessibilityLabel={[title, ...(note ?? [])].join(". ")} accessibilityState={{ checked: selected }} onPress={onSelect} style={{ minHeight: 48, flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 8 }}>
      <View style={{ width: 22, height: 22, alignItems: "center", justifyContent: "center", borderRadius: 11, borderWidth: 1.5, borderColor: selected ? colors.accent : colors.outlineStrong }}>
        {selected ? <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: colors.accent }} /> : null}
      </View>
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <Txt v={selected ? "bodyMedium" : "body"}>{title}</Txt>
        {note?.map((line) => <Txt key={line} v="small" color="muted">{line}</Txt>)}
      </View>
    </Pressable>
  );
}

/** The web's `<select>`: a field that opens its options in a sheet. */
export function SelectField({ label, value, placeholder = "", options, onChange, helper }: { label: string; value: string; placeholder?: string; options: { value: string; label: string }[]; onChange: (v: string) => void; helper?: string }) {
  const { colors, radius } = useTheme();
  const [open, setOpen] = useState(false);
  const shown = options.find((o) => o.value === value)?.label;
  return (
    <View style={{ gap: 8 }}>
      <Txt v="small">{label}</Txt>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${shown ?? placeholder}`}
        onPress={() => setOpen(true)}
        style={({ pressed }) => ({ minHeight: 48, flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 12, borderRadius: radius.md, borderWidth: 1, borderColor: colors.outlineStrong, backgroundColor: pressed ? colors.field : colors.paper })}
      >
        <Txt color={shown ? "ink" : "muted"} numberOfLines={1} style={{ flex: 1 }}>{shown ?? placeholder}</Txt>
        <PhosphorIcon name="caret-down" color={colors.muted} />
      </Pressable>
      {helper ? <Txt v="small" color="muted">{helper}</Txt> : null}
      <Sheet open={open} title={label} onClose={() => setOpen(false)}>
        <View accessibilityRole="radiogroup" accessibilityLabel={label}>
          {options.map((o) => (
            <Radio key={o.value} title={o.label} selected={o.value === value} onSelect={() => { onChange(o.value); setOpen(false); }} />
          ))}
        </View>
      </Sheet>
    </View>
  );
}

export function Stepper({ label, value, min, max, onChange }: { label: string; value: number; min: number; max: number; onChange: (n: number) => void }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
      <Txt style={{ flex: 1 }}>{label}</Txt>
      <Round icon="minus" label={`Menos: ${label}`} disabled={value <= min} onPress={() => onChange(value - 1)} />
      <Txt v="mono" center accessibilityLiveRegion="polite" accessibilityLabel={`${label}: ${value}`} style={{ minWidth: 24, fontSize: 15 }}>{value}</Txt>
      <Round icon="plus" label={`Más: ${label}`} disabled={value >= max} onPress={() => onChange(value + 1)} />
    </View>
  );
}

function Round(props: { icon: string; label: string; disabled: boolean; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <View style={{ overflow: "hidden", borderRadius: 23, borderWidth: 1, borderColor: colors.outlineStrong, backgroundColor: colors.surface }}>
      <IconButton {...props} />
    </View>
  );
}

/** A quiet block of text over the field color, with an icon. */
export function NoteBox({ icon, children }: { icon?: string; children: ReactNode }) {
  const { colors, radius } = useTheme();
  return (
    <View style={{ flexDirection: "row", gap: 12, paddingHorizontal: 16, paddingVertical: 12, borderRadius: radius.md, backgroundColor: colors.field }}>
      {icon ? <PhosphorIcon name={icon} color={colors.ink} /> : null}
      <View style={{ flex: 1, gap: 4 }}>{children}</View>
    </View>
  );
}
