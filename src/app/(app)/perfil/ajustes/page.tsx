import { Archive, CaretLeft, ChatCircleText, FileText, GlobeSimple, LockSimple, Scales, ShieldCheck, ShieldStar, Sparkle } from "@phosphor-icons/react/dist/ssr";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { DeleteAccountButton } from "@/components/DeleteAccountButton";
import { LoadFailed } from "@/components/LoadFailed";
import { HideInNative } from "@/components/NativeShell";
import { NativePlusRow } from "@/components/NativePlusRow";
import { NotificationSection } from "@/components/NotificationSection";
import { OfflineLink } from "@/components/OfflineLink";
import { ShareProfileButton } from "@/components/ShareProfileButton";
import { AccountRows, PreferenceRows } from "@/components/SettingsRows";
import { SignOutButton } from "@/components/SignOutButton";
import { ListRow, ListSection } from "@/components/ui/ListRow";
import { avatarUrl } from "@/lib/avatar";
import { deviceMeta } from "@/domain/widget-code";
import { loadDiscoverable, loadNotifyPrefs } from "@/lib/discover-data";
import { loadWidgetDevices } from "@/lib/widget-devices";
import { createServerClient } from "@/lib/supabase/server";
import { loadPlusAccess } from "@/lib/subscription-access";
import { timezoneLock } from "@/lib/profile-view";
import { getSessionUser, getViewerProfile, viewerMissingDestination } from "@/lib/viewer";
import {
  BACKGROUND_COOKIE,
  BACKGROUND_STRENGTH_COOKIE,
  SURFACE_COOKIE,
  parseBackground,
  parseBackgroundLevel,
  parseSurfaceLevel,
} from "@/lib/background";
import { AdminBarSwitch } from "@/components/AdminBar";
import { ADMIN_BAR_COOKIE, adminBarVisible } from "@/lib/admin/admin-bar";
import { isAdminUser } from "@/lib/client-errors/admin";
import { CUSTOM_COLOR_COOKIE, SAVED_COLORS_COOKIE, parseHexColor, parseSavedColors } from "@/lib/custom-color";
import { latestRelease } from "@/lib/releases";
import { COLOR_COOKIE, THEME_COOKIE, parseColor, parseTheme } from "@/lib/theme";
import { DiscoverableSwitch } from "./DiscoverableSwitch";
import { ExportDataRow } from "./ExportDataRow";
import { NotifyPrefSwitches } from "./NotifyPrefSwitches";
import { WidgetSection } from "./WidgetSection";

export const metadata: Metadata = { title: "Ajustes" };

export default async function AjustesPage() {
  // one auth read and one profile read, both shared with the rest of the request
  const session = await getSessionUser();
  // the privacy switch is not part of the shared viewer read: its own query, started together with
  // the profile (null = the read failed)
  const [profile, discoverable, notifyPrefs, widgetDevices, plus] = await Promise.all([
    getViewerProfile(),
    session
      ? createServerClient()
          .then((supabase) => loadDiscoverable(supabase, session.id))
          .catch((): null => null)
      : Promise.resolve(null),
    session
      ? createServerClient()
          .then((supabase) => loadNotifyPrefs(supabase, session.id))
          .catch((): null => null)
      : Promise.resolve(null),
    session
      ? createServerClient()
          .then((supabase) => loadWidgetDevices(supabase, session.id))
          .catch((): null => null)
      : Promise.resolve(null),
    session
      ? createServerClient()
          .then((supabase) => loadPlusAccess(supabase))
          .catch(() => null)
      : Promise.resolve(null),
  ]);
  if (!profile) redirect(await viewerMissingDestination());

  const theme = parseTheme((await cookies()).get(THEME_COOKIE)?.value);
  const color = parseColor((await cookies()).get(COLOR_COOKIE)?.value);
  const background = parseBackground((await cookies()).get(BACKGROUND_COOKIE)?.value);
  const reminderTime = profile.reminderTime.slice(0, 5);
  const tzLock = timezoneLock(profile.timezoneChangedAt, new Date(), profile.timezone);

  return (
    <main className="mx-auto flex max-w-md flex-col gap-6 px-5 pb-10 pt-1">
      <div className="flex flex-col gap-1">
        <OfflineLink href="/perfil" className="-ml-1 flex h-11 w-fit items-center gap-1 pr-2 text-[17px] text-accent">
          <CaretLeft size={20} weight="light" aria-hidden />
          Perfil
        </OfflineLink>
        <h1 className="text-display font-semibold text-ink">Ajustes</h1>
      </div>

      <ListSection id="ajustes-cuenta" label="Cuenta">
        <NativePlusRow />
        <AccountRows
          firstName={profile.firstName}
          lastName={profile.lastName}
          reminderTime={reminderTime}
          username={profile.username}
          email={session?.email ?? null}
          avatarSrc={avatarUrl(profile.avatarPath, profile.avatarUpdatedAt)}
          avatarPreset={profile.avatarPreset}
        />
      </ListSection>

      {/* Avisos right after cuenta: push and reminders before look prefs and the widget. */}
      <HideInNative>
        <NotificationSection />
      </HideInNative>

      <ListSection id="ajustes-avisos" label="Avisos">
        {notifyPrefs === null ? (
          <div className="border-b border-line px-4 py-3">
            <LoadFailed href="/perfil/ajustes" />
          </div>
        ) : (
          <NotifyPrefSwitches streakRisk={notifyPrefs.streakRisk} weeklySummary={notifyPrefs.weeklySummary} social={notifyPrefs.social} />
        )}
      </ListSection>

      <ListSection id="ajustes-preferencias" label="Preferencias">
        <PreferenceRows
          firstName={profile.firstName}
          lastName={profile.lastName}
          reminderTime={reminderTime}
          timezone={profile.timezone}
          theme={theme}
          color={color}
          background={background}
          backgroundStrength={parseBackgroundLevel((await cookies()).get(BACKGROUND_STRENGTH_COOKIE)?.value)}
          surface={parseSurfaceLevel((await cookies()).get(SURFACE_COOKIE)?.value)}
          customColor={parseHexColor((await cookies()).get(CUSTOM_COLOR_COOKIE)?.value)}
          savedColors={parseSavedColors((await cookies()).get(SAVED_COLORS_COOKIE)?.value)}
          hasPlus={plus?.hasPlus ?? false}
          tzLock={tzLock}
          reminderOn={notifyPrefs?.reminder ?? null}
        />
      </ListSection>

      <ListSection id="ajustes-privacidad" label="Privacidad">
        <ListRow
          icon={<LockSimple size={20} weight="light" />}
          label="Tus fotos solo las ven tus amigos"
          hint="Las fotos de prueba nunca son públicas. Tu perfil público solo muestra tus hábitos públicos."
        />
        {discoverable === null ? (
          <div className="border-b border-line px-4 py-3">
            <LoadFailed href="/perfil/ajustes" />
          </div>
        ) : (
          <DiscoverableSwitch initial={discoverable} />
        )}
        <ListRow
          icon={<Scales size={20} weight="light" />}
          label="Tu peso y tu altura son privados. Nadie más puede verlos."
        />
        <ListRow
          href={`/@${profile.username}`}
          icon={<GlobeSimple size={20} weight="light" />}
          label="Ver perfil público"
          value={`@${profile.username}`}
          mono
          chevron
        />
      </ListSection>

      <ListSection id="ajustes-habitos" label="Hábitos">
        <ListRow href="/habitos/archivados" icon={<Archive size={20} weight="light" />} label="Hábitos archivados" chevron />
      </ListSection>

      <ListSection id="ajustes-widget" label="Widget de Android">
        {widgetDevices === null ? (
          <div className="border-b border-line px-4 py-3">
            <LoadFailed href="/perfil/ajustes" />
          </div>
        ) : (
          <WidgetSection
            devices={widgetDevices.map((d) => ({ id: d.id, label: d.label, meta: deviceMeta(d.createdAt, d.lastUsedAt, new Date()) }))}
          />
        )}
      </ListSection>

      <HideInNative>
        <ListSection id="ajustes-datos" label="Tus datos">
          <ExportDataRow />
        </ListSection>
      </HideInNative>

      <ListSection id="ajustes-ayuda" label="Ayuda">
        <ShareProfileButton kind="invite" label="Invitar a un amigo a Kizuna" variant="row" />
        <ListRow
          href="/perfil/ajustes/novedades"
          icon={<Sparkle size={20} weight="light" />}
          label="Novedades"
          value={`v${latestRelease().version}`}
          mono
          chevron
        />
        <ListRow
          href="/perfil/comentarios"
          icon={<ChatCircleText size={20} weight="light" />}
          label="Reportar un problema o sugerir algo"
          chevron
        />
      </ListSection>

      {isAdminUser(profile.id, process.env.ADMIN_USER_IDS) ? (
        <ListSection id="ajustes-admin" label="Administración" footer="Esta sección solo la ven las cuentas de administración.">
          <ListRow href="/admin" icon={<ShieldStar size={20} weight="light" />} label="Panel de administración" chevron />
          <AdminBarSwitch initial={adminBarVisible((await cookies()).get(ADMIN_BAR_COOKIE)?.value)} />
        </ListSection>
      ) : null}

      <ListSection id="ajustes-legal" label="Legal">
        <ListRow href="/legal/terminos" icon={<FileText size={20} weight="light" />} label="Términos de uso" chevron />
        <ListRow href="/legal/privacidad" icon={<ShieldCheck size={20} weight="light" />} label="Política de privacidad" chevron />
      </ListSection>

      <ListSection id="ajustes-sesion" label="Sesión">
        <SignOutButton variant="row" userId={profile.id} />
      </ListSection>

      <ListSection
        id="ajustes-peligro"
        label="Zona de peligro"
        footer="Se borran tus fotos y datos, y no podrás volver a entrar. Tus amigos conservan el historial de deudas como “Cuenta eliminada”."
      >
        <DeleteAccountButton username={profile.username} variant="row" />
      </ListSection>
    </main>
  );
}
