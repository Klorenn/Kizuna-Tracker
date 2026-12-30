import { Fragment } from "react";
import { Pressable, View } from "react-native";
import { avatarUrl } from "@/lib/avatar";
import { memberSince, streakText } from "@/lib/profile-view";
import { useSaved } from "../data/use-saved";
import { profileUrl, ShareProfileButton } from "../friends/ShareProfileButton";
import { GoalCard } from "../habits/GoalCard";
import { LoadFailed } from "../habits/LoadFailed";
import { PhosphorIcon } from "../icons/svg";
import { useOpen } from "../nav/open-path";
import { useTheme } from "../theme/ThemeProvider";
import { Button, Card, IconButton, ListCard, ListRow, Screen, SectionHeader, Txt } from "../ui";
import { ActivityHeatmap } from "./ActivityHeatmap";
import { BodyCard } from "./BodyCard";
import { loadPerfil, type PerfilData } from "./data";
import { FreezeCard } from "./FreezeCard";
import { HabitStrip } from "./HabitStrip";
import { ProfileIdentity } from "./ProfileIdentity";

export function PerfilScreen() {
  const open = useOpen();
  const saved = useSaved(["perfil"], loadPerfil);
  return (
    <Screen title="Perfil" saved={saved} actions={<IconButton icon="gear-six" label="Ajustes" size={22} onPress={() => open("/perfil/ajustes")} />}>
      {saved.data ? <Perfil data={saved.data} retry={() => void saved.refresh()} /> : null}
    </Screen>
  );
}

function BigStat({ label, value, unit }: { label: string; value: number; unit: "days" | "weeks" }) {
  return (
    <View accessible accessibilityLabel={`${label}: ${value} ${streakText(value, unit)}`} style={{ flex: 1, gap: 6, padding: 16 }}>
      <Txt v="small" color="muted">{label}</Txt>
      <View style={{ flexDirection: "row", alignItems: "baseline", gap: 6 }}>
        <Txt v="mono" style={{ fontSize: 36, lineHeight: 42 }}>{value}</Txt>
        <Txt v="small" color="muted">{streakText(value, unit)}</Txt>
      </View>
    </View>
  );
}

function MiniStat({ label, value }: { label: string; value: number }) {
  return (
    <View accessible accessibilityLabel={`${label}: ${value}`} style={{ flex: 1, minHeight: 48, flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 16 }}>
      <Txt v="small" color="muted" numberOfLines={1} style={{ flex: 1 }}>{label}</Txt>
      <Txt v="mono" style={{ fontSize: 17 }}>{value}</Txt>
    </View>
  );
}

function Perfil({ data, retry }: { data: PerfilData; retry: () => void }) {
  const { colors } = useTheme();
  const open = useOpen();
  const { profile, progress, debt, goals, today } = data;
  const failed = <Card style={{ paddingHorizontal: 16, paddingVertical: 4 }}><LoadFailed onRetry={retry} /></Card>;
  const divider = <View style={{ width: 1, backgroundColor: colors.line }} />;
  const line = { borderTopWidth: 1, borderTopColor: colors.line } as const;
  return (
    <>
      <ProfileIdentity name={`${profile.firstName} ${profile.lastName}`} username={profile.username} src={avatarUrl(profile.avatarPath, profile.avatarUpdatedAt)} preset={profile.avatarPreset} since={memberSince(profile.createdAt, profile.timezone)} />

      <Card>
        {progress ? (
          <View style={{ flexDirection: "row" }}>
            <BigStat label="Racha actual" {...progress.streaks.current} />
            {divider}
            <BigStat label="Mejor racha" {...progress.streaks.best} />
          </View>
        ) : <View style={{ paddingHorizontal: 16, paddingVertical: 4 }}><LoadFailed onRetry={retry} /></View>}
        <View style={[{ flexDirection: "row" }, line]}>
          <MiniStat label="Retos ganados" value={data.record.won} />
          {divider}
          <MiniStat label="Retos perdidos" value={data.record.lost} />
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel={`Deudas, ${debt.caption}, ${debt.amount}`} onPress={() => open("/deudas")} style={({ pressed }) => [{ minHeight: 52, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 8 }, line, pressed && { backgroundColor: colors.field }]}>
          <PhosphorIcon name="receipt" color={colors.ink} />
          <Txt style={{ flex: 1 }}>Deudas</Txt>
          <Txt v="small" color="muted">{debt.caption}</Txt>
          <View style={{ height: 28, justifyContent: "center", paddingHorizontal: 10, borderRadius: 14, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.field }}><Txt v="mono">{debt.amount}</Txt></View>
          <PhosphorIcon name="caret-right" size={18} color={colors.muted} />
        </Pressable>
      </Card>

      {data.freezes ? <FreezeCard {...data.freezes} /> : null}

      <View style={{ gap: 8 }}>
        <SectionHeader label="Tus hábitos" action="Resumen" onAction={() => open("/resumen")} />
        {!progress ? failed : progress.strip.length ? (
          <Card><HabitStrip habits={progress.strip} /></Card>
        ) : (
          <Card style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 16 }}>
            <Txt color="muted" style={{ flex: 1 }}>Aún no tienes hábitos activos.</Txt>
            <Button small variant="secondary" icon="plus" label="Crear hábito" onPress={() => open("/habitos/nuevo")} />
          </Card>
        )}
      </View>

      {progress?.strip.length ? (
        <View style={{ gap: 8 }}>
          <View style={{ minHeight: 24, flexDirection: "row", alignItems: "center" }}>
            <Txt v="section" color="muted" accessibilityRole="header" style={{ flex: 1 }}>Actividad</Txt>
            <Txt v="section" color="muted">12 semanas</Txt>
          </View>
          <Card pad><ActivityHeatmap grid={progress.activity} today={today} /></Card>
        </View>
      ) : null}

      <View style={{ gap: 8 }}>
        <SectionHeader label="Metas" action={goals?.length ? "Ver todas" : undefined} onAction={() => open("/metas")} />
        {!goals ? failed : goals.length ? (
          <Card bar={colors.accent} style={{ paddingVertical: 4, paddingLeft: 19, paddingRight: 16 }}>
            {goals.slice(0, 2).map((g, i) => (
              <Fragment key={g.id}>
                {i > 0 ? <View style={{ height: 1, backgroundColor: colors.line }} /> : null}
                <GoalCard goal={g} archivable={false} />
              </Fragment>
            ))}
          </Card>
        ) : (
          <Card style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 16 }}>
            <View style={{ flex: 1, gap: 2 }}>
              <Txt>Aún no tienes metas</Txt>
              <Txt v="small" color="muted">Semanales o a largo plazo</Txt>
            </View>
            <Button small variant="secondary" label="Crear meta" onPress={() => open("/metas")} />
          </Card>
        )}
      </View>

      <BodyCard entries={data.body} height={profile.heightCm} today={today} />

      <ListCard><ListRow icon="map-trifold" label="Mapa" hint="Un lugar en el mes" chevron onPress={() => open("/mapa")} /></ListCard>

      <View style={{ gap: 8 }}>
        <SectionHeader label="Perfil público" />
        <ListCard>
          <ShareProfileButton kind="profile" url={profileUrl(profile.username)} variant="row" />
          <ListRow icon="globe-simple" label="Ver perfil público" hint="Solo tus hábitos públicos, sin fotos" chevron onPress={() => open(`/@${profile.username}`)} />
        </ListCard>
      </View>
    </>
  );
}
