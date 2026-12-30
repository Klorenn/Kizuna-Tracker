import { es } from "date-fns/locale";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { addDays, formatInZone, localDate } from "@/domain/dates";
import { friendRequestNotice, notificationView } from "@/lib/notification-copy";
import { readRows } from "@/lib/read";
import { actions } from "../api/actions";
import { useAction } from "../api/use-action";
import { useSaved, type Client } from "../data/use-saved";
import { loadMe } from "../data/viewer";
import { PhosphorIcon } from "../icons/svg";
import { useOpen } from "../nav/open-path";
import { useTheme } from "../theme/ThemeProvider";
import { Card, ConfirmSheet, EmptyState, FieldNote, IconButton, ListCard, Screen, SectionHeader, TextButton, Txt } from "../ui";

const icon = (type: string) =>
  /^(friend_|invite_|group_)/.test(type) ? "users" : /^challenge_/.test(type) ? "trophy" : type === "photo_rejected" ? "warning" : type === "new_debt" ? "receipt" : "bell";

export type Notice = { id: string; type: string; title: string; body: string; url: string; read: boolean; at: string };
export type Notices = { timeZone: string; list: Notice[] };

export async function loadNotices(client: Client, userId: string): Promise<Notices> {
  const [me, notes, friendships] = await Promise.all([
    loadMe(client, userId),
    client.from("notifications").select("id,type,payload,read_at,created_at").order("created_at", { ascending: false }).limit(60),
    client.from("friendships").select("requester_id,addressee_id,status").limit(1000),
  ]);
  const links = friendships.data ?? [];
  const incoming = new Set(links.filter((f) => f.status === "pending" && f.addressee_id === userId).map((f) => f.requester_id));
  const friends = new Set(links.filter((f) => f.status === "accepted").map((f) => (f.requester_id === userId ? f.addressee_id : f.requester_id)));
  return {
    timeZone: me.timezone,
    list: readRows(notes).map((r) => {
      const payload = r.payload && typeof r.payload === "object" ? (r.payload as Record<string, unknown>) : {};
      const from = typeof payload.from_id === "string" ? payload.from_id : null;
      const view = r.type === "friend_request" ? friendRequestNotice(payload, from && incoming.has(from) ? "pending" : from && friends.has(from) ? "accepted" : "gone") : notificationView(r.type, payload);
      return { id: r.id, type: r.type, title: view.title, body: view.body, url: view.url, read: r.read_at !== null, at: r.created_at };
    }),
  };
}

export function groupNotices({ list, timeZone }: Notices, now: Date = new Date()): { label: string; format: string; items: Notice[] }[] {
  const today = localDate(now, timeZone);
  const weekAgo = addDays(today, -6);
  const day = (n: Notice) => localDate(new Date(n.at), timeZone);
  return [
    { label: "Hoy", format: "HH:mm", items: list.filter((n) => day(n) >= today) },
    { label: "Esta semana", format: "EEE", items: list.filter((n) => day(n) < today && day(n) >= weekAgo) },
    { label: "Antes", format: "d MMM", items: list.filter((n) => day(n) < weekAgo) },
  ].filter((g) => g.items.length > 0);
}

export function NotificacionesScreen() {
  const { colors } = useTheme();
  const open = useOpen();
  const saved = useSaved(["notices"], loadNotices);
  const act = useAction();
  const [clearing, setClearing] = useState(false);
  const [gone, setGone] = useState<string[]>([]);
  const data = saved.data ? { ...saved.data, list: saved.data.list.filter((n) => !gone.includes(n.id)) } : null;
  // it leaves the list at once and comes back if the server refuses
  const remove = async (id: string) => {
    setGone((g) => [...g, id]);
    if (!(await act.run(() => actions.notificaciones.deleteNotification(id)))) setGone((g) => g.filter((x) => x !== id));
  };
  return (
    <Screen title="Notificaciones" back saved={saved}>
      <FieldNote error={act.error} />
      {data?.list.length === 0 ? <Card><EmptyState title="Todo al día" body="Aquí verás solicitudes, retos, deudas y recordatorios." /></Card> : null}
      {data
        ? groupNotices(data).map((g, i) => (
            <View key={g.label} style={{ gap: 12 }}>
              <SectionHeader label={g.label} action={i === 0 && data.list.some((n) => !n.read) ? "Marcar leídas" : undefined} onAction={() => void act.run(() => actions.notificaciones.markAllRead())} />
              <ListCard>
                {g.items.map((n) => (
                  <View key={n.id} style={{ flexDirection: "row", alignItems: "flex-start" }}>
                    <Pressable accessibilityRole="button" onPress={() => open(n.url)} style={({ pressed }) => ({ flex: 1, flexDirection: "row", gap: 12, paddingVertical: 12, paddingLeft: 16, backgroundColor: pressed ? colors.field : "transparent" })}>
                      <View style={{ width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center", backgroundColor: colors.field }}><PhosphorIcon name={icon(n.type)} color={colors.ink} /></View>
                      <View style={{ flex: 1, gap: 2 }}>
                        <Txt v={n.read ? "body" : "bodyMedium"}>{n.title}</Txt>
                        <Txt v="small" color="muted">{n.body}</Txt>
                      </View>
                      <View style={{ alignItems: "flex-end", gap: 6 }}>
                        <Txt v="small" color="muted">{formatInZone(new Date(n.at), data.timeZone, g.format, { locale: es })}</Txt>
                        {n.read ? null : <View accessible accessibilityLabel="Sin leer" style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: colors.accent }} />}
                      </View>
                    </Pressable>
                    <IconButton icon="x" size={18} color="muted" label={`Borrar: ${n.title}`} disabled={act.pending} onPress={() => void remove(n.id)} />
                  </View>
                ))}
              </ListCard>
            </View>
          ))
        : null}
      {data && data.list.length > 0 ? <View style={{ alignItems: "center" }}><TextButton label="Borrar todas" color="muted" onPress={() => setClearing(true)} /></View> : null}
      <ConfirmSheet open={clearing} title="¿Borrar todas las notificaciones?" confirm="Sí, borrar" error={act.error} onClose={() => setClearing(false)} onConfirm={async () => { if (await act.run(() => actions.notificaciones.deleteAllNotifications())) setClearing(false); }} />
    </Screen>
  );
}
