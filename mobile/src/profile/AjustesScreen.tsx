import { supportsAlternateIcons } from "expo-alternate-app-icons";
import { Linking, View } from "react-native";
import type { NotifyPref } from "@/lib/notify-prefs";
import { latestRelease } from "@/lib/releases";
import { actions } from "../api/actions";
import { useSession } from "../auth/session";
import { useIsAdmin } from "../data/me";
import { useSaved } from "../data/use-saved";
import { ShareProfileButton } from "../friends/ShareProfileButton";
import { LoadFailed } from "../habits/LoadFailed";
import { env } from "../lib/env";
import { BackgroundRow } from "../look/BackgroundRow";
import { ColorRow, ThemeRow } from "../look/rows";
import { useOpen } from "../nav/open-path";
import { ListRow, ListSection, Screen } from "../ui";
import { HandleRow, NameRow, PhotoRow } from "./AccountRows";
import { loadAjustes, type AjustesData } from "./data";
import { ExportRow, PushSection, WidgetConnectRow, WidgetDeviceRow } from "./DeviceRows";
import { AppIconRow, ReminderTimeRow, TimezoneRow } from "./PreferenceRows";
import { DeleteAccountRow, SignOutRow } from "./SessionRows";
import { SwitchRow } from "./SwitchRow";

export function AjustesScreen() {
  const saved = useSaved(["ajustes"], loadAjustes);
  return (
    <Screen title="Ajustes" back="/perfil" saved={saved}>
      {saved.data ? <Ajustes data={saved.data} retry={() => void saved.refresh()} /> : null}
    </Screen>
  );
}

const notify = (kind: NotifyPref) => (next: boolean) => actions.perfil.setNotifyPref(kind, next);

function Ajustes({ data: { profile, notify: prefs, discoverable, devices, hasPlus }, retry }: { data: AjustesData; retry: () => void }) {
  const open = useOpen();
  const { session } = useSession();
  const admin = useIsAdmin();
  const go = (path: string) => ({ chevron: true, onPress: () => open(path) });
  const failed = <View style={{ paddingHorizontal: 16, paddingVertical: 4 }}><LoadFailed onRetry={retry} /></View>;
  return (
    <>
      <ListSection label="Cuenta">
        <ListRow icon="sparkle" label="Kizuna Plus" hint="Estadísticas avanzadas, personalización y exportación" {...go("/premium")} />
        <NameRow profile={profile} />
        <HandleRow username={profile.username} />
        <ListRow icon="envelope-simple" label="Correo" value={session?.user.email ?? "Sin correo"} />
        <PhotoRow profile={profile} />
      </ListSection>

      <PushSection />

      <ListSection label="Avisos">
        {prefs ? (
          <>
            <SwitchRow icon="fire" label="Aviso de racha en peligro" hint="Por la tarde te avisamos si una racha de 3 días o más está por romperse." value={prefs.streakRisk} save={notify("streak_risk")} />
            <SwitchRow icon="calendar-check" label="Resumen semanal" hint="Los domingos por la noche, cómo te fue en la semana." value={prefs.weeklySummary} save={notify("weekly_summary")} />
            <SwitchRow icon="hands-clapping" label="Reacciones y empujones" hint="Cuando un amigo reacciona a tu registro o te da un empujón." value={prefs.social} save={notify("social")} />
          </>
        ) : failed}
      </ListSection>

      <ListSection label="Preferencias">
        <ThemeRow />
        <ColorRow hasPlus={hasPlus} />
        <BackgroundRow hasPlus={hasPlus} />
        {supportsAlternateIcons ? <AppIconRow hasPlus={hasPlus} /> : null}
        {prefs ? <SwitchRow icon="bell-ringing" label="Recordatorio diario" hint="Un aviso a tu hora si aún te queda algo pendiente." value={prefs.reminder} save={notify("reminder")} /> : null}
        <ReminderTimeRow profile={profile} />
        <TimezoneRow profile={profile} />
      </ListSection>

      <ListSection label="Privacidad">
        <ListRow icon="lock-simple" label="Tus fotos solo las ven tus amigos" hint="Las fotos de prueba nunca son públicas. Tu perfil público solo muestra tus hábitos públicos." />
        {discoverable === null ? failed : (
          <SwitchRow icon="users-three" label="Aparecer en sugerencias y en Explorar" hint="Si lo apagas, no apareces en esas listas. Igual pueden agregarte con tu @usuario o tu enlace de invitación." value={discoverable} save={(v) => actions.perfil.setDiscoverable(v)} />
        )}
        <ListRow icon="scales" label="Tu peso y tu altura son privados. Nadie más puede verlos." />
        <ListRow icon="globe-simple" label="Ver perfil público" value={`@${profile.username}`} mono {...go(`/@${profile.username}`)} />
      </ListSection>

      <ListSection label="Hábitos">
        <ListRow icon="archive" label="Hábitos archivados" {...go("/habitos/archivados")} />
      </ListSection>

      <ListSection label="Widget de Android">
        {devices ? (
          <>
            <WidgetConnectRow devices={devices} />
            {devices.map((d) => <WidgetDeviceRow key={d.id} device={d} />)}
          </>
        ) : failed}
      </ListSection>

      <ListSection label="Tus datos"><ExportRow userId={profile.id} /></ListSection>

      <ListSection label="Ayuda">
        <ShareProfileButton kind="invite" label="Invitar a un amigo a Kizuna" variant="row" />
        <ListRow icon="sparkle" label="Novedades" value={`v${latestRelease().version}`} mono {...go("/perfil/ajustes/novedades")} />
        <ListRow icon="chat-circle-text" label="Reportar un problema o sugerir algo" {...go("/perfil/comentarios")} />
      </ListSection>

      {admin ? (
        <ListSection label="Administración" footer="Esta sección solo la ven las cuentas de administración.">
          <ListRow icon="shield-star" label="Panel de administración" chevron onPress={() => void Linking.openURL(`${env().apiUrl}/admin`).catch(() => undefined)} />
        </ListSection>
      ) : null}

      <ListSection label="Legal">
        <ListRow icon="file-text" label="Términos de uso" {...go("/legal/terminos")} />
        <ListRow icon="shield-check" label="Política de privacidad" {...go("/legal/privacidad")} />
      </ListSection>

      <ListSection label="Sesión"><SignOutRow userId={profile.id} /></ListSection>

      <ListSection label="Zona de peligro" footer="Se borran tus fotos y datos, y no podrás volver a entrar. Tus amigos conservan el historial de deudas como “Cuenta eliminada”.">
        <DeleteAccountRow username={profile.username} />
      </ListSection>
    </>
  );
}
