import { AdminShell } from "@/components/admin/ui";
import { ReleaseList } from "@/components/ReleaseList";
import { requireAdmin } from "@/lib/admin/require-admin";
import { RELEASES, latestRelease } from "@/lib/releases";

export const dynamic = "force-dynamic";
export const metadata = { title: "Novedades", robots: { index: false, follow: false } };

/** Owner-only: the same release notes people see in Ajustes > Novedades, plus the team's internal notes. */
export default async function AdminNovedadesPage() {
  await requireAdmin();
  const latest = latestRelease();
  return (
    <AdminShell
      title="Novedades"
      description={`Versión actual: v${latest.version}. Lo que ve la gente en Ajustes > Novedades, más las notas internas de cada versión.`}
    >
      <div className="max-w-2xl">
        <ReleaseList releases={RELEASES} showInternal />
      </div>
    </AdminShell>
  );
}
