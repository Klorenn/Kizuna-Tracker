import { ArrowSquareOut, Info } from "@phosphor-icons/react/dist/ssr";
import { cookies } from "next/headers";
import Link from "next/link";
import { saveSettings } from "@/app/(admin)/admin/ajustes/actions";
import { BackgroundRow } from "@/components/BackgroundRow";
import { ColorRow } from "@/components/ColorRow";
import { ThemeRow } from "@/components/SettingsRows";
import { SettingsForm } from "@/components/admin/SettingsForm";
import { AdminShell, Alert, Panel, When } from "@/components/admin/ui";
import { requireAdmin } from "@/lib/admin/require-admin";
import { isUuid } from "@/lib/admin/users";
import { publicSettingsFrom, settingsMessage, supabaseProjectHost } from "@/lib/app-settings";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  BACKGROUND_COOKIE,
  BACKGROUND_STRENGTH_COOKIE,
  SURFACE_COOKIE,
  parseBackground,
  parseBackgroundStrength,
  parseSurfaceLevel,
} from "@/lib/background";
import { CUSTOM_COLOR_COOKIE, SAVED_COLORS_COOKIE, parseHexColor, parseSavedColors } from "@/lib/custom-color";
import { supabaseUrl } from "@/lib/supabase/env";
import { COLOR_COOKIE, THEME_COOKIE, parseColor, parseTheme } from "@/lib/theme";

export const dynamic = "force-dynamic";
export const metadata = { title: "Ajustes", robots: { index: false, follow: false } };

const LINKS: { href: string; label: string }[] = [
  { href: "https://play.google.com/console", label: "Google Play Console" },
  { href: "https://vercel.com/dashboard", label: "Vercel" },
  { href: "https://supabase.com/dashboard", label: "Supabase" },
  { href: "https://groups.google.com/g/kizuna-tester", label: "Grupo de testers (Google Groups)" },
];

/** Owner-only: ADMIN_USER_IDS (server env). Anyone else, signed in or not, gets the 404. */
export default async function AjustesPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireAdmin();
  const sp = await searchParams;
  const ok = settingsMessage(sp.ok);
  const err = settingsMessage(sp.error);

  const admin = createAdminClient();
  const adminIds = (process.env.ADMIN_USER_IDS ?? "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter((s) => isUuid(s));

  const { data: row, error } = await admin
    .from("app_settings")
    .select("announcement_text, announcement_tone, announcement_active, maintenance, maintenance_message, signups_open, min_android_version, updated_at, updated_by")
    .eq("id", true)
    .maybeSingle();
  const lookupIds = [...new Set([...adminIds, ...(row?.updated_by ? [row.updated_by] : [])])];
  const { data: people } = lookupIds.length
    ? await admin.from("profiles").select("id, username").in("id", lookupIds)
    : { data: [] as { id: string; username: string | null }[] };
  const handle = new Map((people ?? []).map((p) => [p.id, p.username]));
  const now = Date.now();
  const editor = row?.updated_by ? handle.get(row.updated_by) : null;
  const commit = process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? null;
  const host = supabaseProjectHost(supabaseUrl());
  const jar = await cookies();

  return (
    <AdminShell
      title="Ajustes"
      description="Lo que cambies aquí se aplica a toda la app en menos de un minuto."
      aside={
        row ? (
          <p className="text-small text-muted">
            Última modificación: <When iso={row.updated_at} now={now} />
            {editor ? ` por @${editor}` : ""}
          </p>
        ) : null
      }
    >
      {ok ? <Alert tone="success">{ok}</Alert> : null}
      {err ? <Alert tone="error">{err}</Alert> : null}
      {error || !row ? (
        <Alert tone="error">No se pudieron leer los ajustes. Recarga la página; la app sigue funcionando con los valores por defecto.</Alert>
      ) : (
        <SettingsForm initial={publicSettingsFrom(row)} action={saveSettings} />
      )}

      <Panel
        title="Apariencia"
        id="apariencia"
        description="Tema, color y fondo del panel y de la app en este dispositivo. Como admin tienes todas las opciones de Kizuna Plus."
      >
        <div className="-mb-px overflow-hidden rounded-md border border-line">
          <ThemeRow initial={parseTheme(jar.get(THEME_COOKIE)?.value)} />
          <ColorRow
            initial={parseColor(jar.get(COLOR_COOKIE)?.value)}
            hasPlus
            custom={parseHexColor(jar.get(CUSTOM_COLOR_COOKIE)?.value)}
            saved={parseSavedColors(jar.get(SAVED_COLORS_COOKIE)?.value)}
          />
          <BackgroundRow
            initial={parseBackground(jar.get(BACKGROUND_COOKIE)?.value)}
            initialStrength={parseBackgroundStrength(jar.get(BACKGROUND_STRENGTH_COOKIE)?.value)}
            initialSurface={parseSurfaceLevel(jar.get(SURFACE_COOKIE)?.value)}
            hasPlus
          />
        </div>
      </Panel>

      <Panel title="Información" id="informacion" description="Solo lectura.">
        <dl className="grid grid-cols-1 gap-x-6 gap-y-3 text-body sm:grid-cols-[auto_minmax(0,1fr)]">
          <dt className="text-small text-muted sm:text-body">Admins</dt>
          <dd className="text-ink">
            {adminIds.length === 0 ? "—" : adminIds.map((id) => (handle.get(id) ? `@${handle.get(id)}` : "Cuenta sin perfil")).join(", ")}
          </dd>
          <dt className="text-small text-muted sm:text-body">Versión web</dt>
          <dd className={commit ? "font-mono text-ink" : "text-ink"}>{commit ?? "Local (sin commit de Vercel)"}</dd>
          <dt className="text-small text-muted sm:text-body">Supabase</dt>
          <dd className="break-all font-mono text-ink">{host ?? "—"}</dd>
          <dt className="text-small text-muted sm:text-body">Android mínima</dt>
          <dd className={row?.min_android_version ? "font-mono text-ink" : "text-ink"}>{row?.min_android_version ?? "Sin mínimo"}</dd>
        </dl>
        <ul className="mt-5 flex flex-wrap gap-2">
          {LINKS.map((l) => (
            <li key={l.href}>
              <a
                href={l.href}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-10 items-center gap-1.5 rounded-full bg-field px-3.5 text-small font-medium text-ink transition-colors duration-[120ms] hover:bg-line"
              >
                {l.label}
                <ArrowSquareOut size={14} aria-hidden />
              </a>
            </li>
          ))}
          <li>
            <Link
              href="/beta"
              className="inline-flex h-10 items-center gap-1.5 rounded-full bg-field px-3.5 text-small font-medium text-ink transition-colors duration-[120ms] hover:bg-line"
            >
              <Info size={14} aria-hidden />
              Página /beta
            </Link>
          </li>
        </ul>
      </Panel>
    </AdminShell>
  );
}
