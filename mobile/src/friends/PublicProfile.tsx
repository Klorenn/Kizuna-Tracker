import { View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { weekdaysLabel } from "@/domain/weekdays";
import { avatarUrl } from "@/lib/avatar";
import type { ViewerState } from "@/lib/friend-view";
import type { PublicProfileView } from "@/lib/public-profile";
import { PhosphorIcon } from "../icons/svg";
import { useTheme } from "../theme/ThemeProvider";
import { Avatar, Card, EmptyState, TextButton, Txt } from "../ui";
import { AddFriendButton, RequestButtons } from "./FriendActions";
import { SectionNote, useGoTab, useSoft } from "./parts";
import { profileUrl, ShareProfileButton } from "./ShareProfileButton";

type Habit = PublicProfileView["habits"][number];
const CELL = 10;
const STEP = 12;

/** 26 weeks, Monday to Sunday, as two paths (done, not done) instead of 182 views. */
function HabitWeeks({ habit, color }: { habit: Habit; color: string }) {
  const soft = useSoft();
  const cells = habit.weeks.flatMap((col, x) => col.map((d, y) => ({ ...d, at: `M${x * STEP} ${y * STEP}h${CELL}v${CELL}h-${CELL}z` })));
  const path = (done: boolean) => cells.filter((c) => !c.future && c.done === done).map((c) => c.at).join("");
  const width = habit.weeks.length * STEP - 2;
  const height = 7 * STEP - 2;
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={`${cells.filter((c) => c.done).length} días hechos en las últimas 26 semanas`}>
      <View style={{ height: 16 }}>
        {habit.monthLabels.map((m, i) => (m ? <Txt key={i} v="monoSmall" color="muted" style={{ position: "absolute", left: `${(i * STEP * 100) / width}%`, fontSize: 10 }}>{m}</Txt> : null))}
      </View>
      <Svg viewBox={`0 0 ${width} ${height}`} style={{ width: "100%", aspectRatio: width / height }}>
        <Path d={path(false)} fill={soft(color)} />
        <Path d={path(true)} fill={color} />
      </Svg>
    </View>
  );
}

function HabitCard({ habit }: { habit: Habit }) {
  const { colors, radius, habitColor } = useTheme();
  const soft = useSoft();
  const color = habitColor(habit.color);
  const weekly = habit.frequencyType === "weekly";
  return (
    <Card pad>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <View style={{ width: 40, height: 40, alignItems: "center", justifyContent: "center", borderRadius: radius.md, borderWidth: 1.5, borderColor: color, backgroundColor: soft(color) }}>
          <PhosphorIcon name={habit.icon} color={colors.ink} />
        </View>
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <Txt v="bodyMedium" numberOfLines={1}>{habit.name}</Txt>
          <Txt v="small" color="muted">{weekly ? `${habit.targetPerWeek ?? 1} por semana` : habit.weekdays ? weekdaysLabel(habit.weekdays) : "Todos los días"}</Txt>
        </View>
        <View style={{ alignItems: "flex-end" }}>
          <Txt v="title">{habit.streak}</Txt>
          <Txt v="small" color="muted">{weekly ? (habit.streak === 1 ? "semana" : "semanas") : habit.streak === 1 ? "día" : "días"}</Txt>
        </View>
      </View>
      <HabitWeeks habit={habit} color={color} />
    </Card>
  );
}

/** What anybody may see of a profile, with the action that fits who is looking. */
export function PublicProfile({ profile: p, state, friendshipId }: { profile: PublicProfileView; state: ViewerState; friendshipId: string | null }) {
  const { colors } = useTheme();
  const goTab = useGoTab();
  return (
    <View style={{ gap: 16 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 16 }}>
        <Avatar name={p.displayName} size="L" src={avatarUrl(p.avatarPath, p.avatarUpdatedAt)} preset={p.avatarPreset} />
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <Txt v="title" accessibilityRole="header" numberOfLines={1}>{p.displayName}</Txt>
          <Txt v="mono" color="muted" numberOfLines={1}>{`@${p.username}`}</Txt>
        </View>
      </View>
      {state === "self" ? (
        <View>
          <Txt v="small" color="muted">Así te ve alguien que no es tu amigo.</Txt>
          <TextButton label="Volver a tu perfil" onPress={() => goTab("/perfil")} />
        </View>
      ) : null}
      {state === "incoming" && friendshipId ? <RequestButtons friendshipId={friendshipId} name={p.displayName.split(" ")[0]} /> : null}
      <View style={{ flexDirection: "row", gap: 12 }}>
        {state === "incoming" || state === "self" ? null : (
          <View style={{ flex: 1 }}>
            <AddFriendButton username={p.username} initial={state === "outgoing" ? "pending" : "idle"} />
          </View>
        )}
        <View style={{ flex: 1 }}>
          <ShareProfileButton kind="profile" url={profileUrl(p.username)} label="Copiar link" icon="link" />
        </View>
      </View>
      <SectionNote label="Hábitos públicos" note={String(p.habits.length)} />
      {p.habits.length === 0 ? (
        <Card><EmptyState title="Sin hábitos públicos" body="Todavía no comparte ningún hábito." /></Card>
      ) : (
        p.habits.map((h, i) => <HabitCard key={`${i}-${h.name}`} habit={h} />)
      )}
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <PhosphorIcon name="lock" size={16} color={colors.muted} />
        <Txt v="small" color="muted" style={{ flex: 1 }}>Las fotos de prueba nunca son públicas. Solo las ven sus amigos.</Txt>
      </View>
    </View>
  );
}
