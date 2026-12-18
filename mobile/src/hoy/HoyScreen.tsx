import { TZDate } from "@date-fns/tz";
import { addEventListener } from "@react-native-community/netinfo";
import { useRouter } from "expo-router";
import * as Crypto from "expo-crypto";
import { useEffect, useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { localDate } from "@/domain/dates";
import { habitSubtitle, type TodayRow } from "@/domain/today";
import { useSession } from "../auth/session";
import { SafeTop } from "../components/SafeTop";
import { PhosphorIcon } from "../icons/svg";
import { FONT } from "../theme/fonts";
import { useTheme } from "../theme/ThemeProvider";
import { enqueue, overlayToday } from "./outbox";
import { readOutbox, readSnapshot, subscribeHoy, writeOutbox } from "./store";
import type { HoySnapshot, Op, QuantityOp } from "./types";

/** Shown when a tap cannot be queued (photo, reading, workout, time, series, distance). */
const NEEDS_NET = "Esto necesita internet.";
const EMPTY = "Todavía no hay hábitos en este teléfono. Se guardan cuando haya internet.";
const OFFLINE_TAB = "Sin señal puedes marcar hábitos, sumar cantidad y marcar pasos en Hoy.";

const TABS = [
  { href: "/", label: "Hoy", icon: "house" },
  { href: "/amigos", label: "Amigos", icon: "users" },
  { href: "/retos", label: "Retos", icon: "trophy" },
  { href: "/resumen", label: "Resumen", icon: "chart-bar" },
  { href: "/perfil", label: "Perfil", icon: "user" },
] as const;

function clock(iso: string, tz: string): string {
  try {
    const d = new TZDate(new Date(iso), tz);
    const p = (n: number) => String(n).padStart(2, "0");
    return `${p(d.getHours())}:${p(d.getMinutes())}`;
  } catch {
    return "";
  }
}

function banner(snapshot: HoySnapshot, pending: number): string {
  const time = clock(snapshot.savedAt, snapshot.timeZone);
  const when = time ? `Guardado a las ${time}` : "Guardado en este teléfono";
  if (pending === 0) return when;
  return `${when} · ${pending === 1 ? "1 cambio por enviar" : `${pending} cambios por enviar`}`;
}

function queue(userId: string, op: Op) {
  const current = readOutbox(userId)?.ops ?? [];
  writeOutbox({ userId, ops: enqueue(current, op) });
}

function lastQuantity(snapshot: HoySnapshot, ops: readonly Op[], habitId: string): QuantityOp | { entryId: string; amount: number } | null {
  const adds = ops.filter((op): op is QuantityOp => op.kind === "quantity" && op.op === "add" && op.habitId === habitId && op.day === snapshot.today);
  if (adds.length > 0) return adds[adds.length - 1];
  const removed = new Set(ops.filter((op): op is QuantityOp => op.kind === "quantity" && op.op === "remove").map((op) => op.entryId));
  const base = (snapshot.quantity[habitId] ?? []).filter((entry) => !removed.has(entry.id));
  const last = base[base.length - 1];
  return last ? { entryId: last.id, amount: last.amount } : null;
}

/**
 * Native Hoy. It reads MMKV and writes the outbox before any network. With nothing stored yet
 * the list is empty; it does not send the person to the web.
 */
export function HoyScreen() {
  const { colors, radius } = useTheme();
  const router = useRouter();
  const userId = useSession().session?.user.id ?? null;
  const [rev, setRev] = useState(0);
  const [online, setOnline] = useState(false);
  const [tab, setTab] = useState<(typeof TABS)[number]["href"]>("/");
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => subscribeHoy(() => setRev((n) => n + 1)), []);
  useEffect(() => addEventListener((state) => setOnline(state.isConnected === true)), []);

  const snapshot = useMemo(() => (userId ? readSnapshot(userId) : null), [userId, rev]);
  const ops = useMemo(() => (userId ? (readOutbox(userId)?.ops ?? []) : []), [userId, rev]);
  const rows = snapshot ? overlayToday(snapshot, ops).rows : [];

  function openWeb(path: string) {
    router.replace(`/?path=${encodeURIComponent(path)}&n=${Date.now()}` as never);
  }

  function blocked(habitId: string) {
    setNotice(NEEDS_NET);
    if (online) openWeb(`/habitos/${habitId}`);
  }

  function stamp() {
    if (!snapshot) return null;
    return { day: localDate(new Date(), snapshot.timeZone), zone: snapshot.timeZone };
  }

  function toggleHabit(row: TodayRow) {
    if (!userId) return;
    const when = stamp();
    if (!when) return;
    setNotice(null);
    queue(userId, { kind: "check", habitId: row.id, ...when, op: row.done ? "undo" : "check" });
  }

  function toggleItem(row: TodayRow, itemId: string, checked: boolean) {
    if (!userId) return;
    const when = stamp();
    if (!when) return;
    setNotice(null);
    queue(userId, { kind: "item", habitId: row.id, itemId, ...when, op: checked ? "undo" : "check" });
  }

  function addQuantity(row: TodayRow) {
    if (!userId || !row.quantity) return;
    const when = stamp();
    if (!when) return;
    setNotice(null);
    queue(userId, { kind: "quantity", entryId: Crypto.randomUUID(), habitId: row.id, amount: row.quantity.config.step, ...when, op: "add" });
  }

  function removeQuantity(row: TodayRow) {
    if (!userId || !snapshot) return;
    const when = stamp();
    const last = lastQuantity(snapshot, ops, row.id);
    if (!when || !last) return;
    setNotice(null);
    const amount = "amount" in last ? last.amount : 0;
    queue(userId, { kind: "quantity", entryId: last.entryId, habitId: row.id, amount, ...when, op: "remove" });
  }

  function onTab(href: (typeof TABS)[number]["href"]) {
    if (href === "/") {
      setTab("/");
      return;
    }
    if (online) {
      openWeb(href);
      return;
    }
    setTab(href);
  }

  const offline = TABS.find((item) => item.href === tab && item.href !== "/");

  return (
    <SafeTop testID="hoy-screen">
      <View style={styles.column}>
        {snapshot ? <Text style={[styles.banner, { color: colors.muted }]}>{banner(snapshot, ops.length)}</Text> : null}
        {notice ? (
          <Text style={[styles.notice, { color: colors.alertText, backgroundColor: colors.alertSoft, borderRadius: radius.md }]}>{notice}</Text>
        ) : null}
        <ScrollView style={styles.list} contentContainerStyle={styles.listContent}>
          {offline ? (
            <View style={styles.empty}>
              <Text style={[styles.title, { color: colors.text }]}>{offline.label}</Text>
              <Text style={[styles.body, { color: colors.muted }]}>{OFFLINE_TAB}</Text>
            </View>
          ) : rows.length === 0 ? (
            <Text style={[styles.body, { color: colors.muted }]}>{EMPTY}</Text>
          ) : (
            rows.map((row) => (
              <HabitRow
                key={row.id}
                row={row}
                onToggle={() => toggleHabit(row)}
                onItem={(itemId, checked) => toggleItem(row, itemId, checked)}
                onAdd={() => addQuantity(row)}
                onRemove={() => removeQuantity(row)}
                onBlocked={() => blocked(row.id)}
              />
            ))
          )}
        </ScrollView>
        <View style={[styles.nav, { borderTopColor: colors.line, backgroundColor: colors.paper }]}>
          {TABS.map((item) => {
            const active = item.href === tab;
            return (
              <Pressable key={item.href} accessibilityRole="button" onPress={() => onTab(item.href)} style={styles.tab}>
                <View style={[styles.icon, { borderRadius: radius.full, backgroundColor: active ? colors.accentSoft : "transparent" }]}>
                  <PhosphorIcon name={item.icon} color={active ? colors.accent : colors.muted} />
                </View>
                <Text style={{ color: active ? colors.ink : colors.muted, fontFamily: active ? FONT.semibold : FONT.regular, fontSize: 12 }}>{item.label}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>
    </SafeTop>
  );
}

function HabitRow({
  row,
  onToggle,
  onItem,
  onAdd,
  onRemove,
  onBlocked,
}: {
  row: TodayRow;
  onToggle: () => void;
  onItem: (itemId: string, checked: boolean) => void;
  onAdd: () => void;
  onRemove: () => void;
  onBlocked: () => void;
}) {
  const { colors, radius } = useTheme();
  const simple = row.logType === "none" && row.items.length === 0 && !row.requiresPhoto;
  const quantity = row.logType === "quantity" && row.quantity !== null && row.items.length === 0;
  const subtitle = habitSubtitle(row);
  const body = (
    <View style={styles.rowText}>
      <Text style={[styles.name, { color: colors.text }]}>{row.name}</Text>
      {subtitle ? <Text style={[styles.sub, { color: colors.muted }]}>{subtitle}</Text> : null}
      {row.done ? <Text style={[styles.done, { color: colors.accent }]}>Hecho</Text> : null}
    </View>
  );
  return (
    <View style={[styles.row, { borderColor: colors.line, backgroundColor: colors.surface, borderRadius: radius.md }]}>
      {simple ? (
        <Pressable accessibilityRole="button" onPress={onToggle}>
          {body}
        </Pressable>
      ) : quantity ? (
        <View style={styles.quantity}>
          {body}
          <View style={styles.stepper}>
            <Pressable accessibilityRole="button" accessibilityLabel="Restar" onPress={onRemove} style={[styles.step, { borderColor: colors.line }]}>
              <Text style={{ color: colors.text, fontFamily: FONT.medium }}>−</Text>
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel="Sumar" onPress={onAdd} style={[styles.step, { borderColor: colors.line, backgroundColor: colors.accentSoft }]}>
              <Text style={{ color: colors.accent, fontFamily: FONT.medium }}>+</Text>
            </Pressable>
          </View>
        </View>
      ) : row.items.length > 0 ? (
        <View>
          {body}
          {row.items.map((item) => (
            <Pressable key={item.id} accessibilityRole="button" onPress={() => (item.requiresPhoto ? onBlocked() : onItem(item.id, item.checked))} style={styles.item}>
              <Text style={{ color: item.checked ? colors.accent : colors.text, fontFamily: FONT.regular }}>{item.checked ? "Hecho · " : ""}{item.label}</Text>
            </Pressable>
          ))}
        </View>
      ) : (
        <Pressable accessibilityRole="button" onPress={onBlocked}>
          {body}
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  column: { flex: 1 },
  banner: { fontFamily: FONT.regular, fontSize: 13, paddingHorizontal: 16, paddingTop: 12 },
  notice: { fontFamily: FONT.medium, fontSize: 14, marginHorizontal: 16, marginTop: 8, padding: 12 },
  list: { flex: 1 },
  listContent: { padding: 16, gap: 8 },
  empty: { gap: 6 },
  title: { fontFamily: FONT.semibold, fontSize: 18 },
  body: { fontFamily: FONT.regular, fontSize: 15, lineHeight: 22 },
  row: { borderWidth: 1, padding: 12 },
  rowText: { gap: 2 },
  name: { fontFamily: FONT.semibold, fontSize: 16 },
  sub: { fontFamily: FONT.regular, fontSize: 13 },
  done: { fontFamily: FONT.medium, fontSize: 13 },
  quantity: { flexDirection: "row", alignItems: "center", gap: 12 },
  stepper: { flexDirection: "row", gap: 8 },
  step: { minWidth: 44, minHeight: 44, borderWidth: 1, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  item: { minHeight: 44, justifyContent: "center" },
  nav: { flexDirection: "row", borderTopWidth: 1, paddingTop: 4, paddingBottom: 4 },
  tab: { flex: 1, minHeight: 56, alignItems: "center", justifyContent: "center", gap: 2 },
  icon: { width: 52, height: 28, alignItems: "center", justifyContent: "center" },
});
