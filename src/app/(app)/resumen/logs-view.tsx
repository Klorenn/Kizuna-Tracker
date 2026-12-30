import { CaretLeft } from "@phosphor-icons/react/dist/ssr";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { OfflineLink } from "@/components/OfflineLink";
import { localDate } from "@/domain/dates";
import { createServerClient } from "@/lib/supabase/server";
import { getSessionUser, getViewerProfile } from "@/lib/viewer";
import { VALUE_BASE, valueSizeClass } from "@/lib/value-size";
import { loadLogHabits, logsBase, type LogsBase } from "./logs-view-data";

export * from "./logs-view-data";

// Shared by the REGISTROS detail views (lectura, gimnasio, grupo, ejercicio). Owner only:
// everything is read with the user's own session.

export type LogsContext = LogsBase & { supabase: Awaited<ReturnType<typeof createServerClient>>; userId: string };

/** Session, local today and the habits whose colors paint the charts (first active of each type). */
export async function loadLogsContext(): Promise<LogsContext> {
  const supabase = await createServerClient();
  const user = await getSessionUser();
  if (!user) redirect("/bienvenida");
  // two independent reads in one round trip (the habits list also gives the drill-downs their
  // colors and the ownership check of /resumen/cantidad/[habitId])
  const [profile, logHabits] = await Promise.all([getViewerProfile(), loadLogHabits(supabase, user.id)]);
  if (!profile) redirect("/login?error=perfil");
  return { supabase, userId: user.id, ...logsBase(logHabits, localDate(new Date(), profile.timezone)) };
}

export function DetailHeader({ title, backHref = "/resumen", backLabel = "Resumen" }: { title: string; backHref?: string; backLabel?: string }) {
  return (
    <>
      <div className="flex items-center">
        <OfflineLink href={backHref} className="flex h-11 items-center gap-1 text-[17px] text-accent">
          <CaretLeft size={20} weight="light" aria-hidden />
          {backLabel}
        </OfflineLink>
      </div>
      <h1 className="text-display font-semibold text-ink">{title}</h1>
    </>
  );
}

/** A big mono number with its label, for the totals row of a detail view. */
export function Stat({ label, value, caption }: { label: string; value: ReactNode; caption?: string }) {
  return (
    <div className="flex min-w-0 flex-1 flex-col gap-0.5">
      <p className="truncate text-small text-muted">{label}</p>
      <p data-value className={`${VALUE_BASE} ${typeof value === "string" ? valueSizeClass(value) : "text-[28px]"}`}>
        {value}
      </p>
      {caption ? <p className="truncate text-small text-muted">{caption}</p> : null}
    </div>
  );
}
