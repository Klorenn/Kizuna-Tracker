import { TZDate } from "@date-fns/tz";
import NetInfo, { addEventListener } from "@react-native-community/netinfo";
import { format } from "date-fns";
import { es } from "date-fns/locale";
import { useRouter } from "expo-router";
import * as Crypto from "expo-crypto";
import { useEffect, useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { localDate } from "@/domain/dates";
import { formatAmount, progressLabel, stepAmount } from "@/domain/quantity";
import { baseSubtitle, habitSubtitle, type TodayRow } from "@/domain/today";
import { useSession } from "../auth/session";
import { Cat } from "../components/Cat";
import { SafeTop } from "../components/SafeTop";
import { PhosphorIcon, SvgImage, ringXml } from "../icons/svg";
import { FONT } from "../theme/fonts";
import { useTheme } from "../theme/ThemeProvider";
import { hoyLink } from "./online";
import { dropPhoto, enqueue, overlayToday, queuedPhoto } from "./outbox";
import { forgetPhoto, recoverProofPhoto, takeProofPhoto } from "./photo";
import { clearPendingPhoto, readOutbox, readPendingPhoto, readSnapshot, subscribeHoy, writeOutbox, writePendingPhoto } from "./store";
import type { HoySnapshot, Op, PhotoOp, QuantityOp } from "./types";

/** Shown when a tap cannot be queued (reading, workout, time, series, distance). */
const NEEDS_NET = "Esto necesita internet.";
const EMPTY = "Todavía no hay hábitos en este teléfono. Se guardan cuando haya internet.";
const OTHER_DAY = "Estos datos son de otro día";
const OTHER_DAY_EMPTY = "No hay hábitos de hoy en este teléfono. Vuelve con conexión para actualizar.";
const PHOTO_SAVED = "Guardada · se envía sola";
const CAMERA_OPEN = "Abriendo la cámara…";
const OFFLINE_TAB = "Sin señal puedes marcar hábitos, sumar cantidad, marcar pasos y tomar fotos en Hoy.";
const OFFLINE_BANNER =
  "Sin conexión. Puedes mirar lo ya abierto; marcas, pasos, sumas y fotos se guardan y se envían solas.";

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

function datosDe(snapshot: HoySnapshot): string {
  const time = clock(snapshot.savedAt, snapshot.timeZone);
  if (!time) return "Datos guardados en este teléfono";
  const savedDay = localDate(new Date(snapshot.savedAt), snapshot.timeZone);
  if (savedDay === snapshot.today) return `Datos de ${time}`;
  try {
    return `Datos de ${format(new TZDate(new Date(snapshot.savedAt), snapshot.timeZone), "d MMM", { locale: es })} · ${time}`;
  } catch {
    return `Datos de ${time}`;
  }
}

function pendingCopy(count: number): string {
  if (count <= 0) return "";
  if (count === 1) return "1 cambio se enviará al volver la señal.";
  return `${count} cambios se enviarán al volver la señal.`;
}

function queue(userId: string, op: Op) {
  const current = readOutbox(userId)?.ops ?? [];
  writeOutbox({ userId, ops: enqueue(current, op) });
}

function queuePhoto(userId: string, habitId: string, itemId: string | undefined, day: string, zone: string, uri: string) {
  const current = readOutbox(userId)?.ops ?? [];
  const previous = current.find(
    (op): op is PhotoOp => op.kind === "photo" && op.habitId === habitId && (op.itemId ?? "") === (itemId ?? "") && op.day === day,
  );
  const next: PhotoOp = { kind: "photo", habitId, uri, day, zone, op: "check", ...(itemId ? { itemId } : {}) };
  writeOutbox({ userId, ops: enqueue(current, next) });
  if (previous && previous.uri !== uri) void forgetPhoto(previous.uri);
}

function undoPhoto(userId: string, habitId: string, itemId: string | undefined, day: string) {
  const current = readOutbox(userId)?.ops ?? [];
  const { ops, dropped } = dropPhoto(current, habitId, itemId, day);
  if (!dropped) return;
  writeOutbox({ userId, ops });
  void forgetPhoto(dropped.uri);
}

function lastQuantity(snapshot: HoySnapshot, ops: readonly Op[], habitId: string): QuantityOp | { entryId: string; amount: number } | null {
  const adds = ops.filter((op): op is QuantityOp => op.kind === "quantity" && op.op === "add" && op.habitId === habitId && op.day === snapshot.today);
  if (adds.length > 0) return adds[adds.length - 1];
  const removed = new Set(ops.filter((op): op is QuantityOp => op.kind === "quantity" && op.op === "remove").map((op) => op.entryId));
  const base = (snapshot.quantity[habitId] ?? []).filter((entry) => !removed.has(entry.id));
  const last = base[base.length - 1];
  return last ? { entryId: last.id, amount: last.amount } : null;
}

function ProgressRing({ value, color, label }: { value: number; color: string; label?: string }) {
  const { colors } = useTheme();
  const pct = Math.max(0, Math.min(100, Math.round(value)));
  return (
    <View style={styles.ring} accessibilityRole="image" accessibilityLabel={label ?? `${pct}% completado`}>
      <SvgImage xml={ringXml({ pct, track: colors.field, color })} width={36} height={36} />
      <Text style={[styles.ringPct, { color: colors.ink, fontFamily: FONT.semibold }]}>{pct}%</Text>
    </View>
  );
}

function Box({ done, size = 24 }: { done: boolean; size?: number }) {
  const { colors, radius } = useTheme();
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: radius.sm,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: done ? colors.accent : colors.surface,
        borderWidth: done ? 0 : 1.5,
        borderColor: colors.outlineStrong,
      }}
    >
      {done ? <PhosphorIcon name="check" weight="bold" size={size >= 24 ? 16 : 14} color={colors.onAccent} /> : null}
    </View>
  );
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
  const [takingPhoto, setTakingPhoto] = useState(false);

  useEffect(() => subscribeHoy(() => setRev((n) => n + 1)), []);
  useEffect(() => {
    const apply = (state: { isConnected: boolean | null; isInternetReachable?: boolean | null }) => setOnline(hoyLink(state) === true);
    const unsubscribe = addEventListener(apply);
    void NetInfo.fetch().then(apply);
    return unsubscribe;
  }, []);
  useEffect(() => {
    if (!userId) return;
    const pending = readPendingPhoto(userId);
    if (!pending) return;
    let cancel = false;
    const today = localDate(new Date(), pending.zone);
    if (pending.day !== today) {
      clearPendingPhoto();
      return;
    }
    void recoverProofPhoto().then((shot) => {
      if (cancel) return;
      clearPendingPhoto();
      if (!shot) return;
      if ("error" in shot) {
        setNotice(shot.error);
        return;
      }
      queuePhoto(userId, pending.habitId, pending.itemId, pending.day, pending.zone, shot.uri);
    });
    return () => {
      cancel = true;
    };
  }, [userId]);

  const snapshot = useMemo(() => (userId ? readSnapshot(userId) : null), [userId, rev]);
  const ops = useMemo(() => (userId ? (readOutbox(userId)?.ops ?? []) : []), [userId, rev]);
  const todayNow = snapshot ? localDate(new Date(), snapshot.timeZone) : localDate(new Date(), "UTC");
  const otherDay = Boolean(snapshot && snapshot.today !== todayNow);
  const view = snapshot ? overlayToday(snapshot, otherDay ? [] : ops) : { rows: [] as TodayRow[], doneCount: 0, total: 0, bestDailyStreak: 0 };
  const rows = view.rows;
  const pct = view.total === 0 ? 0 : (view.doneCount / view.total) * 100;
  const allDone = view.total > 0 && view.doneCount === view.total;
  const pending = pendingCopy(ops.length);
  const dateLabel = snapshot
    ? format(new TZDate(new Date(), snapshot.timeZone), "EEE d MMM", { locale: es })
    : format(new Date(), "EEE d MMM", { locale: es });
  const locked = otherDay || takingPhoto;

  function openWeb(path: string) {
    router.replace(`/?path=${encodeURIComponent(path)}&n=${Date.now()}` as never);
  }

  function blocked(habitId: string) {
    setNotice(NEEDS_NET);
    if (online) openWeb(`/habitos/${habitId}`);
  }

  function stamp() {
    if (!snapshot || otherDay) return null;
    return { day: localDate(new Date(), snapshot.timeZone), zone: snapshot.timeZone };
  }

  function toggleHabit(row: TodayRow) {
    if (!userId || locked) return;
    const when = stamp();
    if (!when) return;
    setNotice(null);
    queue(userId, { kind: "check", habitId: row.id, ...when, op: row.done ? "undo" : "check" });
  }

  function toggleItem(row: TodayRow, itemId: string, checked: boolean) {
    if (!userId || locked) return;
    const when = stamp();
    if (!when) return;
    setNotice(null);
    if (checked && queuedPhoto(ops, row.id, itemId, when.day)) {
      undoPhoto(userId, row.id, itemId, when.day);
      return;
    }
    queue(userId, { kind: "item", habitId: row.id, itemId, ...when, op: checked ? "undo" : "check" });
  }

  function addQuantity(row: TodayRow) {
    if (!userId || locked || !row.quantity) return;
    const when = stamp();
    if (!when) return;
    setNotice(null);
    queue(userId, { kind: "quantity", entryId: Crypto.randomUUID(), habitId: row.id, amount: row.quantity.config.step, ...when, op: "add" });
  }

  function removeQuantity(row: TodayRow) {
    if (!userId || locked || !snapshot) return;
    const when = stamp();
    const last = lastQuantity(snapshot, ops, row.id);
    if (!when || !last) return;
    setNotice(null);
    const amount = "amount" in last ? last.amount : 0;
    queue(userId, { kind: "quantity", entryId: last.entryId, habitId: row.id, amount, ...when, op: "remove" });
  }

  function undoQueuedPhoto(row: TodayRow, itemId?: string) {
    if (!userId || locked) return;
    const when = stamp();
    if (!when) return;
    setNotice(null);
    undoPhoto(userId, row.id, itemId, when.day);
  }

  async function takePhoto(row: TodayRow, itemId?: string) {
    if (!userId || takingPhoto || otherDay) return;
    const when = stamp();
    if (!when) return;
    setTakingPhoto(true);
    setNotice(CAMERA_OPEN);
    writePendingPhoto({ userId, habitId: row.id, day: when.day, zone: when.zone, ...(itemId ? { itemId } : {}) });
    try {
      const shot = await takeProofPhoto();
      clearPendingPhoto();
      if (!shot) {
        setNotice(null);
        return;
      }
      if ("error" in shot) {
        setNotice(shot.error);
        return;
      }
      setNotice(null);
      queuePhoto(userId, row.id, itemId, when.day, when.zone, shot.uri);
    } finally {
      setTakingPhoto(false);
    }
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
        <ScrollView style={styles.list} contentContainerStyle={styles.listContent}>
          {offline ? (
            <View style={styles.empty}>
              <Text style={[styles.pageTitle, { color: colors.ink }]}>{offline.label}</Text>
              <Text style={[styles.body, { color: colors.muted }]}>{OFFLINE_TAB}</Text>
            </View>
          ) : (
            <>
              <Text style={[styles.pageTitle, { color: colors.ink }]}>Hoy</Text>
              <Text style={[styles.date, { color: colors.muted }]}>{dateLabel}</Text>
              {!online ? <Text style={[styles.status, { color: colors.muted }]}>{OFFLINE_BANNER}</Text> : null}
              {otherDay ? <Text style={[styles.status, { color: colors.muted }]}>{OTHER_DAY}</Text> : snapshot ? <Text style={[styles.status, { color: colors.muted }]}>{datosDe(snapshot)}</Text> : null}
              {pending ? <Text style={[styles.status, { color: colors.muted }]}>{pending}</Text> : null}
              {notice ? (
                <Text style={[styles.notice, { color: colors.alertText, backgroundColor: colors.alertSoft, borderRadius: radius.md }]}>{notice}</Text>
              ) : null}
              {rows.length === 0 ? (
                <Text style={[styles.body, { color: colors.muted }]}>{otherDay ? OTHER_DAY_EMPTY : EMPTY}</Text>
              ) : (
                <>
                  <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.line, borderRadius: radius.lg }]}>
                    <View style={[styles.accentBar, { backgroundColor: colors.accent }]} />
                    <View style={styles.cardHead}>
                      <View style={styles.cardHeadText}>
                        <Text style={[styles.cardTitle, { color: colors.ink }]}>Tus hábitos de hoy</Text>
                        <Text style={[styles.cardMeta, { color: colors.muted }]}>
                          {view.total === 0 ? "Hoy descansan todos" : `${view.doneCount} de ${view.total} hechos`}
                          {view.bestDailyStreak > 0 ? (
                            <>
                              {" · racha de "}
                              <Text style={{ fontFamily: FONT.monoMedium, color: colors.ink }}>{view.bestDailyStreak}</Text>
                              {view.bestDailyStreak === 1 ? " día" : " días"}
                            </>
                          ) : null}
                        </Text>
                      </View>
                      <ProgressRing value={pct} color={colors.accent} />
                    </View>
                    {rows.map((row, index) => (
                      <View key={row.id} style={index > 0 ? { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line } : null}>
                        <HabitRow
                          row={row}
                          locked={locked}
                          photo={snapshot ? queuedPhoto(ops, row.id, undefined, snapshot.today) : null}
                          itemPhoto={(itemId) => (snapshot ? queuedPhoto(ops, row.id, itemId, snapshot.today) : null)}
                          onToggle={() => toggleHabit(row)}
                          onItem={(itemId, checked) => toggleItem(row, itemId, checked)}
                          onAdd={() => addQuantity(row)}
                          onRemove={() => removeQuantity(row)}
                          onBlocked={() => blocked(row.id)}
                          onPhoto={(itemId) => void takePhoto(row, itemId)}
                          onUndoPhoto={(itemId) => undoQueuedPhoto(row, itemId)}
                        />
                      </View>
                    ))}
                  </View>
                  {allDone ? (
                    <View style={styles.doneDay}>
                      <Cat accent={colors.accent} size={56} asset="sleep" />
                      <Text style={[styles.body, { color: colors.muted }]}>Listo por hoy. Descansa.</Text>
                    </View>
                  ) : null}
                </>
              )}
            </>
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
  locked,
  photo,
  itemPhoto,
  onToggle,
  onItem,
  onAdd,
  onRemove,
  onBlocked,
  onPhoto,
  onUndoPhoto,
}: {
  row: TodayRow;
  locked: boolean;
  photo: PhotoOp | null;
  itemPhoto: (itemId: string) => PhotoOp | null;
  onToggle: () => void;
  onItem: (itemId: string, checked: boolean) => void;
  onAdd: () => void;
  onRemove: () => void;
  onBlocked: () => void;
  onPhoto: (itemId?: string) => void;
  onUndoPhoto: (itemId?: string) => void;
}) {
  const { colors, habitColor, radius } = useTheme();
  const simple = row.logType === "none" && row.items.length === 0 && !row.requiresPhoto;
  const quantity = row.logType === "quantity" && row.quantity !== null && row.items.length === 0;
  const time = row.logType === "time" && row.items.length === 0 && !row.requiresPhoto;
  const subtitle = quantity ? baseSubtitle(row) : habitSubtitle(row);
  const tint = habitColor(row.color);
  const checkedItems = row.items.filter((item) => item.checked).length;
  const photoQueued = Boolean(photo);

  const text = (
    <View style={styles.rowText}>
      <View style={styles.nameLine}>
        <View style={[styles.dot, { backgroundColor: tint }]} />
        <Text
          numberOfLines={1}
          style={[
            styles.name,
            { color: row.done || row.restsToday ? colors.muted : colors.ink, textDecorationLine: row.done ? "line-through" : "none" },
          ]}
        >
          {row.name}
        </Text>
      </View>
      <View style={styles.subLine}>
        {photoQueued ? <Text style={[styles.sub, styles.subGrow, { color: colors.muted }]}>{PHOTO_SAVED}</Text> : subtitle ? <Text style={[styles.sub, styles.subGrow, { color: colors.muted }]}>{subtitle}</Text> : null}
        {row.frozenYesterday ? <Text style={styles.sub}>❄️</Text> : null}
        {row.streak > 0 ? (
          <Text style={styles.streak}>
            <Text style={{ fontFamily: FONT.mono, color: colors.ink }}>{row.streak}</Text>
            <Text style={{ fontFamily: FONT.regular, color: colors.muted }}>{row.frequency.type === "daily" ? " d" : " sem"}</Text>
          </Text>
        ) : null}
      </View>
    </View>
  );

  const action = row.items.length > 0 ? (
    <Text style={[styles.count, { color: colors.muted }]}>
      {checkedItems} de {row.items.length}
    </Text>
  ) : row.requiresPhoto && (!row.done || photoQueued) ? (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={photoQueued ? `Otra foto: ${row.name}` : `Foto: ${row.name}`}
      onPress={locked ? undefined : () => onPhoto()}
      style={[styles.chip, { backgroundColor: colors.accentSoft, borderRadius: radius.full, opacity: locked ? 0.5 : 1 }]}
    >
      <PhosphorIcon name="camera" size={16} color={colors.accent} />
      <Text style={[styles.chipText, { color: colors.accent }]}>{photoQueued ? "Otra" : "Foto"}</Text>
    </Pressable>
  ) : time && !row.done ? (
    <Pressable accessibilityRole="button" accessibilityLabel={`Medir tiempo de ${row.name}`} onPress={onBlocked} style={[styles.chip, { backgroundColor: colors.accentSoft, borderRadius: radius.full }]}>
      <PhosphorIcon name="timer" size={16} color={colors.accent} />
      <Text style={[styles.chipText, { color: colors.accent }]}>Medir</Text>
    </Pressable>
  ) : null;

  const box = quantity ? (
    <View style={styles.boxHit} />
  ) : simple || time ? (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={locked ? { checked: row.done, disabled: true } : { checked: row.done }}
      accessibilityLabel={row.name}
      onPress={locked ? undefined : onToggle}
      style={styles.boxHit}
    >
      <Box done={row.done} />
    </Pressable>
  ) : (
    <Pressable
      accessibilityRole={photoQueued ? "checkbox" : row.requiresPhoto && !row.done ? "button" : undefined}
      accessibilityState={photoQueued ? (locked ? { checked: true, disabled: true } : { checked: true }) : undefined}
      accessibilityLabel={photoQueued ? row.name : row.requiresPhoto && !row.done ? `Registrar ${row.name}` : undefined}
      onPress={locked ? undefined : photoQueued ? () => onUndoPhoto() : row.requiresPhoto && !row.done ? () => onPhoto() : undefined}
      style={styles.boxHit}
    >
      <Box done={row.done} />
    </Pressable>
  );

  return (
    <View>
      <View style={styles.row}>
        {box}
        {simple || time ? (
          <Pressable accessibilityRole="button" onPress={locked ? undefined : onToggle} style={styles.rowMain}>
            {text}
          </Pressable>
        ) : row.requiresPhoto && !row.done && row.items.length === 0 ? (
          <Pressable accessibilityRole="button" onPress={locked ? undefined : () => onPhoto()} style={styles.rowMain}>
            {text}
          </Pressable>
        ) : photoQueued ? (
          <Pressable accessibilityRole="button" onPress={locked ? undefined : () => onUndoPhoto()} style={styles.rowMain}>
            {text}
          </Pressable>
        ) : (
          <View style={styles.rowMain}>{text}</View>
        )}
        {action}
      </View>
      {row.items.length > 0 ? (
        <View style={styles.items}>
          {row.items.map((item) => {
            const queued = itemPhoto(item.id);
            return (
              <Pressable
                key={item.id}
                accessibilityRole="checkbox"
                accessibilityState={locked ? { checked: item.checked, disabled: true } : { checked: item.checked }}
                accessibilityLabel={item.label}
                onPress={
                  locked
                    ? undefined
                    : queued
                      ? () => onUndoPhoto(item.id)
                      : () => (item.requiresPhoto && !item.checked ? onPhoto(item.id) : onItem(item.id, item.checked))
                }
                style={styles.item}
              >
                <Box done={item.checked} size={22} />
                <Text style={[styles.itemLabel, { color: item.checked ? colors.muted : colors.ink, textDecorationLine: item.checked ? "line-through" : "none" }]}>
                  {item.label}
                </Text>
                {queued ? (
                  <Text style={[styles.sub, { color: colors.muted }]}>{PHOTO_SAVED}</Text>
                ) : item.requiresPhoto && !item.checked ? (
                  <View style={[styles.chip, { backgroundColor: colors.accentSoft, borderRadius: radius.full }]}>
                    <PhosphorIcon name="camera" size={16} color={colors.accent} />
                    <Text style={[styles.chipText, { color: colors.accent }]}>Foto</Text>
                  </View>
                ) : (
                  <Text style={[styles.itemTime, { color: item.checked ? colors.muted : colors.outlineStrong }]}>{item.checked ? item.time : "—"}</Text>
                )}
              </Pressable>
            );
          })}
        </View>
      ) : null}
      {quantity && row.quantity ? (
        <QuantityBlock row={row} tint={tint} locked={locked} onAdd={onAdd} onRemove={onRemove} />
      ) : null}
    </View>
  );
}

function QuantityBlock({
  row,
  tint,
  locked,
  onAdd,
  onRemove,
}: {
  row: TodayRow;
  tint: string;
  locked: boolean;
  onAdd: () => void;
  onRemove: () => void;
}) {
  const { colors, radius } = useTheme();
  const quantity = row.quantity!;
  const { config, total } = quantity;
  const pct = config.target > 0 ? (total / config.target) * 100 : 0;
  const label = progressLabel(total, config);
  const stepText = formatAmount(stepAmount(config), config);
  const goal = row.done || (config.target > 0 && total >= config.target);
  return (
    <View style={styles.quantity}>
      <View style={styles.quantityHead}>
        <ProgressRing value={pct} color={tint} label={label} />
        <View style={styles.quantityCopy}>
          <Text style={[styles.progress, { color: colors.ink }]}>{label}</Text>
          {goal ? (
            <View style={styles.goal}>
              <PhosphorIcon name="check" size={16} color={colors.accent} />
              <Text style={[styles.sub, { color: colors.ink }]}>Meta de hoy cumplida</Text>
            </View>
          ) : null}
        </View>
      </View>
      <View style={styles.quantityActions}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Restar"
          onPress={locked ? undefined : onRemove}
          style={[styles.minus, { borderColor: colors.line, borderRadius: radius.md, backgroundColor: colors.surface, opacity: locked ? 0.5 : 1 }]}
        >
          <Text style={{ color: colors.ink, fontFamily: FONT.medium, fontSize: 20 }}>−</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Sumar"
          onPress={locked ? undefined : onAdd}
          style={[styles.plus, { backgroundColor: colors.accent, borderRadius: radius.md, opacity: locked ? 0.5 : 1 }]}
        >
          <Text style={{ color: colors.onAccent, fontFamily: FONT.monoMedium, fontSize: 15 }}>+{stepText}</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  column: { flex: 1 },
  list: { flex: 1 },
  listContent: { paddingHorizontal: 20, paddingTop: 20, paddingBottom: 40, gap: 12 },
  empty: { gap: 8, paddingTop: 8 },
  pageTitle: { fontFamily: FONT.semibold, fontSize: 44, lineHeight: 48, letterSpacing: -0.8 },
  date: { fontFamily: FONT.regular, fontSize: 13, marginTop: -4 },
  status: { fontFamily: FONT.regular, fontSize: 13, lineHeight: 18 },
  notice: { fontFamily: FONT.medium, fontSize: 14, padding: 12 },
  body: { fontFamily: FONT.regular, fontSize: 15, lineHeight: 22 },
  card: { borderWidth: 1, overflow: "hidden", paddingTop: 16, paddingBottom: 4, paddingHorizontal: 16, paddingLeft: 19 },
  accentBar: { position: "absolute", left: 0, top: 0, bottom: 0, width: 3 },
  cardHead: { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 4 },
  cardHeadText: { flex: 1, minWidth: 0 },
  cardTitle: { fontFamily: FONT.semibold, fontSize: 17, letterSpacing: -0.3 },
  cardMeta: { fontFamily: FONT.regular, fontSize: 13, lineHeight: 20, marginTop: 2 },
  ring: { flexDirection: "row", alignItems: "center", gap: 8 },
  ringPct: { fontSize: 17, letterSpacing: -0.3 },
  row: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 60, paddingVertical: 10 },
  boxHit: { width: 44, height: 44, marginLeft: -10, alignItems: "center", justifyContent: "center" },
  rowMain: { flex: 1, minWidth: 0 },
  rowText: { gap: 2 },
  nameLine: { flexDirection: "row", alignItems: "center", gap: 8 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  name: { flex: 1, fontFamily: FONT.regular, fontSize: 16 },
  subLine: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 4, minHeight: 20, paddingLeft: 16 },
  sub: { fontFamily: FONT.regular, fontSize: 13 },
  subGrow: { flexShrink: 1 },
  streak: { marginLeft: 4, flexShrink: 0 },
  count: { fontFamily: FONT.monoMedium, fontSize: 13 },
  chip: { minHeight: 44, paddingHorizontal: 12, flexDirection: "row", alignItems: "center", gap: 4, flexShrink: 0 },
  chipText: { fontFamily: FONT.medium, fontSize: 13 },
  items: { paddingLeft: 40, paddingBottom: 8 },
  item: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: 12 },
  itemLabel: { flex: 1, fontFamily: FONT.regular, fontSize: 16 },
  itemTime: { fontFamily: FONT.monoMedium, fontSize: 15 },
  quantity: { paddingLeft: 40, paddingBottom: 12, gap: 12 },
  quantityHead: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 48 },
  quantityCopy: { flex: 1, minWidth: 0, gap: 2 },
  progress: { fontFamily: FONT.mono, fontSize: 13 },
  goal: { flexDirection: "row", alignItems: "center", gap: 4 },
  quantityActions: { flexDirection: "row", alignItems: "center", gap: 8 },
  minus: { width: 44, height: 44, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  plus: { flex: 1, height: 44, alignItems: "center", justifyContent: "center" },
  doneDay: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 12, paddingVertical: 8 },
  nav: { flexDirection: "row", borderTopWidth: 1, paddingTop: 4, paddingBottom: 4 },
  tab: { flex: 1, minHeight: 56, alignItems: "center", justifyContent: "center", gap: 2 },
  icon: { width: 52, height: 28, alignItems: "center", justifyContent: "center" },
});
