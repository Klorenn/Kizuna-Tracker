import { Pressable, View } from "react-native";
import { groupByDay, type FeedEntry } from "@/lib/feed";
import { PhosphorIcon } from "../icons/svg";
import { useOpen } from "../nav/open-path";
import { useTheme } from "../theme/ThemeProvider";
import { Avatar, ListCard, Txt } from "../ui";
import { Dot, useSoft } from "./parts";
import { ProofPhoto } from "./ProofPhoto";
import { ReactionBar } from "./ReactionBar";

/** Icon + words in a pill, never color alone. */
function Pill({ icon, text, bg, tint, ring }: { icon: string; text: string; bg: string; tint: string; ring?: string }) {
  return (
    <View style={{ minHeight: 28, flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 10, borderRadius: 14, borderWidth: 1, borderColor: ring ?? "transparent", backgroundColor: bg }}>
      <PhosphorIcon name={icon} size={14} color={tint} />
      <Txt v="smallMedium">{text}</Txt>
    </View>
  );
}

function StatusChip({ status }: { status: NonNullable<FeedEntry["status"]> }) {
  const { colors } = useTheme();
  const open = useOpen();
  if (status.kind === "rejected") return <Pill icon="prohibit" text={status.byMe ? "La rechazaste" : "Rechazada"} bg={colors.alertSoft} tint={colors.alertText} />;
  const text = `Se aprueba sola en ${status.hours} h`;
  return (
    <Pressable accessibilityRole="link" accessibilityLabel={text} hitSlop={8} onPress={() => open(`/retos/${status.challengeId}`)}>
      <Pill icon="clock" text={text} bg={colors.field} tint={colors.ink} />
    </Pressable>
  );
}

/**
 * One friend check-in: who (avatar and name), the habit with its identity color, what happened, when, and the streak or
 * review status when it matters. `showPerson={false}` on the friend's own profile, where the person is already the page.
 */
export function ActivityItem({ entry, showPerson = true }: { entry: FeedEntry; showPerson?: boolean }) {
  const { colors, habitColor } = useTheme();
  const soft = useSoft();
  const open = useOpen();
  const color = habitColor(entry.habit.color);
  const { person, streak, status } = entry;
  return (
    <View style={{ flexDirection: "row", gap: 12, paddingHorizontal: 16, paddingVertical: 14 }}>
      {showPerson ? <Avatar name={person.name} src={person.avatar} preset={person.avatarPreset} /> : null}
      <View style={{ flex: 1, minWidth: 0, gap: 6 }}>
        <View style={{ minHeight: 24, flexDirection: "row", alignItems: "center", gap: 8 }}>
          {showPerson ? (
            <Pressable accessibilityRole="link" accessibilityLabel={person.name} hitSlop={{ top: 10, bottom: 10 }} onPress={() => open(`/@${person.username}`)} style={{ flex: 1, minWidth: 0 }}>
              <Txt v="bodyMedium" numberOfLines={1}>{person.name}</Txt>
            </Pressable>
          ) : (
            <View style={{ flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: 8 }}>
              <Dot color={color} />
              <Txt numberOfLines={1} style={{ flex: 1 }}>{entry.hasPhoto ? entry.habit.name : entry.copy}</Txt>
            </View>
          )}
          <Txt v="monoSmall" color="muted">{entry.time}</Txt>
        </View>
        {entry.hasPhoto ? (
          <ProofPhoto uri={entry.photoUrl} label={`Foto de ${entry.habit.name}`} height={208}>
            <Txt v="subtitle" color="onMedia">{entry.copy}</Txt>
          </ProofPhoto>
        ) : showPerson ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <Dot color={color} />
            <Txt style={{ flex: 1 }}>{entry.copy}</Txt>
          </View>
        ) : null}
        {streak || status ? (
          <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 12, rowGap: 6 }}>
            {streak?.milestone ? <Pill icon="fire" text={streak.text} bg={soft(color)} tint={colors.ink} ring={color} /> : null}
            {streak && !streak.milestone ? (
              <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                <PhosphorIcon name="fire" size={14} color={colors.muted} />
                <Txt v="small" color="muted">{streak.text}</Txt>
              </View>
            ) : null}
            {status ? <StatusChip status={status} /> : null}
          </View>
        ) : null}
        {status?.kind === "rejected" ? null : <ReactionBar checkinId={entry.id} initial={entry.reactions} />}
      </View>
    </View>
  );
}

/** Check-ins grouped by day ("Hoy", "Ayer", "Lun 20 nov"), one card per day. A group that continues the previous page's day skips the label. */
export function ActivityDays({ items, today, continuesFrom = null, showPerson = true }: { items: FeedEntry[]; today: string; continuesFrom?: string | null; showPerson?: boolean }) {
  return (
    <>
      {groupByDay(items, today, continuesFrom).map((g) => (
        <View key={g.date} style={{ gap: 8 }}>
          {g.continued ? null : <Txt v="section" color="muted" accessibilityRole="header" style={{ paddingTop: 4 }}>{g.label}</Txt>}
          <ListCard>{g.items.map((e) => <ActivityItem key={e.id} entry={e} showPerson={showPerson} />)}</ListCard>
        </View>
      ))}
    </>
  );
}
