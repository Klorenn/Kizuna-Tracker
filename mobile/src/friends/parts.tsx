import { useIsFetching, useQueryClient } from "@tanstack/react-query";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useRef, useState, type ReactNode } from "react";
import { Pressable, View, type ViewStyle } from "react-native";
import type { Saved } from "../data/use-saved";
import { PhosphorIcon } from "../icons/svg";
import { routeFor } from "../nav/routes";
import { useTheme } from "../theme/ThemeProvider";
import { Button, Card, FieldNote, TextButton, Txt } from "../ui";

/** State that starts from a prop and starts over when a fresh read changes that prop. */
export function useSynced<T>(value: T): [T, (next: T) => void] {
  const [s, set] = useState({ seen: value, now: value });
  if (s.seen !== value) set({ seen: value, now: value });
  return [s.seen !== value ? value : s.now, (now) => set((p) => ({ ...p, now }))];
}

/** Goes to a tab that is already under this screen (the web's `router.replace("/amigos")`) instead of stacking another. */
export function useGoTab(): (path: string) => void {
  const router = useRouter();
  return useCallback(
    (path) => {
      const href = routeFor(path);
      if (href) router.dismissTo(href as never);
    },
    [router],
  );
}

/** A visited tab stays mounted: coming back to it reads again, as opening the page does on the web. */
export function useRefreshOnFocus(list: Saved<unknown>[]) {
  const latest = useRef(list);
  latest.current = list;
  useFocusEffect(
    useCallback(() => {
      for (const s of latest.current) if (s.data !== undefined && !s.refreshing) void s.refresh();
    }, []),
  );
}

/** A habit's color at the web's soft mix. */
export function useSoft(): (color: string) => string {
  const { isDark } = useTheme();
  return (color) => `${color}${isDark ? "3d" : "29"}`;
}

/** One quiet line and a retry, in place of a list that would pass for "nothing yet". */
export function LoadFailed() {
  const client = useQueryClient();
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 8 }}>
      <Txt v="small" color="muted">No pudimos cargar esto. Inténtalo de nuevo.</Txt>
      <TextButton label="Reintentar" onPress={() => void client.invalidateQueries()} />
    </View>
  );
}

/** A section whose read failed: says so, and reads the screen again. */
export function SectionRetry({ what }: { what: string }) {
  const client = useQueryClient();
  const busy = useIsFetching() > 0;
  return (
    <Card pad>
      <FieldNote error={`No pudimos cargar ${what}.`} />
      <Button variant="secondary" label={busy ? "Cargando…" : "Reintentar"} disabled={busy} onPress={() => void client.invalidateQueries()} />
    </Card>
  );
}

/** Section label with a note on the right ("2 nuevas", a count); `quiet` paints it like the label. */
export function SectionNote({ label, note, quiet = false }: { label: string; note?: string; quiet?: boolean }) {
  return (
    <View style={{ minHeight: 24, flexDirection: "row", alignItems: "center", gap: 8 }}>
      <Txt v="section" color="muted" accessibilityRole="header" style={{ flex: 1 }}>{label}</Txt>
      {note ? <Txt v="section" color={quiet ? "muted" : "accent"}>{note}</Txt> : null}
    </View>
  );
}

export const Dot = ({ color, size = 10 }: { color: string; size?: number }) => <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: color }} />;

/** Row `i` of `n` in a virtualized list, drawn so that all of them look like one `ListCard`. */
export function CardRow({ i, n, children }: { i: number; n: number; children: ReactNode }) {
  const { colors, radius } = useTheme();
  const top = i === 0 ? radius.lg : 0;
  const bottom = i === n - 1 ? radius.lg : 0;
  const box: ViewStyle = {
    overflow: "hidden", backgroundColor: colors.surface, borderColor: colors.line, borderLeftWidth: 1, borderRightWidth: 1, borderTopWidth: 1, borderBottomWidth: i === n - 1 ? 1 : 0,
    borderTopLeftRadius: top, borderTopRightRadius: top, borderBottomLeftRadius: bottom, borderBottomRightRadius: bottom,
  };
  return <View style={box}>{children}</View>;
}

/** 44 px round button: filled (accept) or outlined (reject). */
export function RoundButton({ icon, label, filled = false, disabled, onPress }: { icon: string; label: string; filled?: boolean; disabled?: boolean; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => ({ width: 44, height: 44, alignItems: "center", justifyContent: "center", borderRadius: 22, borderWidth: 1.5, borderColor: colors.accent, opacity: disabled ? 0.5 : 1, backgroundColor: filled ? (pressed ? colors.accentHover : colors.accent) : pressed ? colors.accentSoft : "transparent" })}
    >
      <PhosphorIcon name={icon} color={filled ? colors.onAccent : colors.accent} />
    </Pressable>
  );
}
