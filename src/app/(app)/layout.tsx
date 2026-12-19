import { SerwistProvider } from "@serwist/turbopack/react";
import { cookies, headers } from "next/headers";
import { AdminBar } from "@/components/AdminBar";
import { BottomNav } from "@/components/BottomNav";
import { NativeBackBridge } from "@/components/NativeBackBridge";
import { NativeShellProvider } from "@/components/NativeShell";
import { OfflineBanner } from "@/components/OfflineBanner";
import { OfflineSync } from "@/components/OfflineSync";
import { ShellWarmup } from "@/components/ShellWarmup";
import { AppAnnouncement } from "@/components/app-settings/AppAnnouncement";
import { MaintenancePill, MaintenanceScreen } from "@/components/app-settings/MaintenanceScreen";
import { ADMIN_BAR_COOKIE, adminBarVisible } from "@/lib/admin/admin-bar";
import { ensureAdminPlus } from "@/lib/admin/admin-plus";
import { appGate, needsUserForGate } from "@/lib/app-settings";
import { isAdminUser } from "@/lib/client-errors/admin";
import { readPublicSettings } from "@/lib/app-settings.server";
import { isNativeUA } from "@/lib/native-shell";
import { createServerClient } from "@/lib/supabase/server";
import { getSessionUser } from "@/lib/viewer";

/** Signed-in user id, only looked up while maintenance is on (admins pass). A failure counts as "not an admin". */
async function currentUserId(): Promise<string | null> {
  try {
    const { data } = await (await createServerClient()).auth.getUser();
    return data?.user?.id ?? null;
  } catch {
    return null;
  }
}

export default async function AppLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  // inside the native app's WebView (UA marker) the web IS the app: the bottom nav stays; only web install/push UI is hidden
  const native = isNativeUA((await headers()).get("user-agent"));
  // Owner settings (admin Ajustes), cached; a failed read fails open (no banner, no block).
  const settings = await readPublicSettings();
  const userId = needsUserForGate(settings) ? await currentUserId() : null;
  const gate = appGate(settings, userId, process.env.ADMIN_USER_IDS);
  if (gate.block) return <MaintenanceScreen message={settings.maintenanceMessage} />;
  // Admins only (ADMIN_USER_IDS): they always have Plus, and get a strip to the panel they can hide.
  // The session read is the one every page already makes (memoised per request); with no admins
  // configured nothing is read at all.
  const adminId = process.env.ADMIN_USER_IDS ? ((await getSessionUser().catch(() => null))?.id ?? null) : null;
  const isAdmin = isAdminUser(adminId, process.env.ADMIN_USER_IDS);
  if (isAdmin && adminId) await ensureAdminPlus(adminId);
  const showAdminBar = isAdmin && adminBarVisible((await cookies()).get(ADMIN_BAR_COOKIE)?.value);
  return (
    <SerwistProvider swUrl="/serwist/sw.js" disable={process.env.NODE_ENV === "development"}>
      <NativeShellProvider native={native}>
        {gate.pill ? <MaintenancePill /> : null}
        <OfflineBanner />
        <OfflineSync />
        <ShellWarmup />
        {showAdminBar ? <AdminBar /> : null}
        {gate.announcement ? <AppAnnouncement text={gate.announcement.text} tone={gate.announcement.tone} /> : null}
        <div className="pb-[calc(3.5rem+env(safe-area-inset-bottom))]">{children}</div>
        <BottomNav />
        {native ? <NativeBackBridge /> : null}
      </NativeShellProvider>
    </SerwistProvider>
  );
}
