import type { ReactNode } from "react";
import { View } from "react-native";
import type { FriendKind } from "@/domain/friend-kind";
import { firstName } from "@/lib/challenge-view";
import type { FriendProfileData } from "@/lib/friend-profile-data";
import { balanceCopy } from "@/lib/friend-view";
import type { NudgeState } from "@/lib/nudge";
import { streakText, type activityGrid } from "@/lib/profile-view";
import { useOpen } from "../nav/open-path";
import { ActivityHeatmap } from "../profile/ActivityHeatmap";
import { useTheme } from "../theme/ThemeProvider";
import { Avatar, Button, Card, ListCard, ListRow, SectionHeader, Txt } from "../ui";
import { ActivityDays } from "./ActivityItem";
import { FriendHabitList } from "./FriendHabitList";
import { FriendKindButton, KindPill } from "./FriendKindButton";
import { FriendOverflow } from "./FriendOverflow";
import type { FriendCard } from "./load";
import { NudgeButton } from "./NudgeButton";
import { SectionNote, SectionRetry, useGoTab } from "./parts";

/** Two halves with a hairline between them. */
function Halves({ children, line }: { children: [ReactNode, ReactNode]; line: boolean }) {
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: "row", borderTopWidth: line ? 1 : 0, borderTopColor: colors.line }}>
      <View style={{ flex: 1 }}>{children[0]}</View>
      <View style={{ flex: 1, borderLeftWidth: 1, borderLeftColor: colors.line }}>{children[1]}</View>
    </View>
  );
}

function BigStat({ label, value, unit }: { label: string; value: number; unit: "days" | "weeks" }) {
  return (
    <View accessible style={{ gap: 6, padding: 16 }}>
      <Txt v="small" color="muted">{label}</Txt>
      <View style={{ flexDirection: "row", alignItems: "baseline", gap: 6 }}>
        <Txt v="mono" style={{ fontSize: 36, lineHeight: 40 }}>{value}</Txt>
        <Txt v="small" color="muted">{streakText(value, unit)}</Txt>
      </View>
    </View>
  );
}

function MiniStat({ label, value }: { label: string; value: number }) {
  return (
    <View accessible style={{ minHeight: 48, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8, paddingHorizontal: 16 }}>
      <Txt v="small" color="muted" numberOfLines={1} style={{ flexShrink: 1 }}>{label}</Txt>
      <Txt v="mono" style={{ fontSize: 17 }}>{value}</Txt>
    </View>
  );
}

/** "Agregar sub-reto" when an open challenge with them accepts one, "Ver reto" when it does not, "Retar" otherwise. */
export function RetarAction({ friendId, openChallenge }: { friendId: string; openChallenge: { id: string; canAdd: boolean } | null }) {
  const open = useOpen();
  const [icon, label, path] = openChallenge?.canAdd
    ? ["plus", "Agregar sub-reto", `/retos/nuevo?reto=${openChallenge.id}`]
    : openChallenge
      ? ["eye", "Ver reto", `/retos/${openChallenge.id}`]
      : ["flag", "Retar", `/retos/nuevo?amigo=${friendId}`];
  return <Button icon={icon} label={label} style={{ flex: 1 }} onPress={() => open(path)} />;
}

/** /@usuario of an accepted friend: the language of your own Perfil, plus what you share. The screen puts it in a `Screen`. */
export function FriendProfileView({ friend, data, today, kind, ownActivity, nudge = "none" }: {
  friend: FriendCard;
  data: FriendProfileData;
  today: string;
  /** null when the label could not be read: the pill stays "Amigos" and cannot be changed */
  kind: FriendKind | null;
  /** your own 12 weeks; null when that read failed */
  ownActivity: ReturnType<typeof activityGrid> | null;
  nudge?: NudgeState;
}) {
  const open = useOpen();
  const goTab = useGoTab();
  const first = firstName(friend.name, friend.name);
  const balance = balanceCopy(data.record.balance, first);
  const live = data.challenges.filter((c) => c.state === "open");
  const done = data.challenges.filter((c) => c.state === "done").slice(0, 10);
  const [habitsFailed, challengesFailed, latestFailed] = (["habits", "challenges", "latest"] as const).map((s) => data.failed.includes(s));
  return (
    <>
      <View style={{ gap: 20 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 16 }}>
          <Avatar name={friend.name} size="XL" src={friend.avatar} preset={friend.avatarPreset} />
          <View style={{ flex: 1, minWidth: 0, alignItems: "flex-start", gap: 4 }}>
            <Txt v="heading" accessibilityRole="header" numberOfLines={2} style={{ fontSize: 26, lineHeight: 30 }}>{friend.name}</Txt>
            <Txt v="mono" color="muted" numberOfLines={1}>{`@${friend.username}`}</Txt>
            {kind ? <FriendKindButton friendId={friend.id} kind={kind} /> : <KindPill label="Amigos" />}
          </View>
        </View>
        <View style={{ flexDirection: "row", gap: 8 }}>
          <RetarAction friendId={friend.id} openChallenge={challengesFailed || !live[0] ? null : live[0]} />
          <FriendOverflow userId={friend.id} firstName={first} />
        </View>
        <NudgeButton friendId={friend.id} firstName={first} initial={nudge} />
      </View>

      {habitsFailed && challengesFailed ? (
        <SectionRetry what="su progreso" />
      ) : (
        <Card>
          {habitsFailed ? null : (
            <Halves line={false}>
              <BigStat label="Racha actual" {...data.streaks.current} />
              <BigStat label="Mejor racha" {...data.streaks.best} />
            </Halves>
          )}
          {challengesFailed ? null : (
            <Halves line={!habitsFailed}>
              <MiniStat label="Le ganaste" value={data.record.won} />
              <MiniStat label="Te ganó" value={data.record.lost} />
            </Halves>
          )}
          {balance && !challengesFailed ? <BalanceRow text={balance} onPress={() => open("/deudas")} /> : null}
        </Card>
      )}

      <View style={{ gap: 8 }}>
        <SectionHeader label="Sus hábitos" />
        {habitsFailed ? (
          <SectionRetry what="sus hábitos" />
        ) : data.habits.length === 0 ? (
          <Card pad><Txt color="muted">{`${first} todavía no comparte hábitos contigo.`}</Txt></Card>
        ) : (
          <FriendHabitList habits={data.habits} />
        )}
      </View>

      {data.habits.length > 0 || ownActivity ? (
        <View style={{ gap: 8 }}>
          <SectionNote label="Actividad" note="12 semanas" quiet />
          <Card pad style={{ gap: 20 }}>
            {ownActivity ? (
              <View style={{ gap: 8 }}>
                <Txt v="smallMedium">Tú</Txt>
                <ActivityHeatmap grid={ownActivity} today={today} />
              </View>
            ) : null}
            {data.habits.length > 0 ? (
              <View style={{ gap: 8 }}>
                <Txt v="smallMedium">{first}</Txt>
                <ActivityHeatmap grid={data.activity} today={today} />
              </View>
            ) : null}
          </Card>
          {latestFailed || data.latest.items.length > 0 ? (
            <View style={{ gap: 8, paddingTop: 8 }}>
              <SectionHeader label="Últimos registros" />
              {latestFailed ? <SectionRetry what="los últimos registros" /> : <ActivityDays items={data.latest.items} today={today} showPerson={false} />}
            </View>
          ) : null}
        </View>
      ) : null}

      <View style={{ gap: 8 }}>
        <SectionHeader label="Retos entre ustedes" action="Ver retos" onAction={() => goTab("/retos")} />
        {challengesFailed ? (
          <SectionRetry what="los retos" />
        ) : data.challenges.length === 0 ? (
          <Card pad><Txt color="muted">Aún no tienen retos. Rétalo a cumplir un hábito.</Txt></Card>
        ) : (
          <ListCard>
            {[...live, ...done].map((c) => <ListRow key={c.id} label={c.title} hint={c.summary} value={c.state === "open" ? "Activo" : c.outcome} chevron onPress={() => open(`/retos/${c.id}`)} />)}
          </ListCard>
        )}
      </View>
    </>
  );
}

function BalanceRow({ text, onPress }: { text: string; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <View style={{ borderTopWidth: 1, borderTopColor: colors.line }}>
      <ListRow icon="receipt" label={text} chevron onPress={onPress} />
    </View>
  );
}
