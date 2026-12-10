import { Wrench } from "@phosphor-icons/react/dist/ssr";

/** Full-screen notice for non-admins while maintenance mode is on (rendered by the (app) layout). */
export function MaintenanceScreen({ message }: { message: string | null }) {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 px-6 py-12 text-center">
      <span aria-hidden className="flex size-16 items-center justify-center rounded-full bg-accent-soft text-accent">
        <Wrench size={30} weight="fill" />
      </span>
      <h1 className="text-heading font-semibold text-balance text-ink">Estamos haciendo mantenimiento</h1>
      <p className="max-w-sm text-body text-pretty text-muted">
        {message ?? "Kizuna vuelve en un rato. Tus hábitos y rachas están a salvo."}
      </p>
    </main>
  );
}

/** Small reminder for admins, who still see the app normally. In flow (above the banner), so it never covers content. */
export function MaintenancePill() {
  return (
    <div className="flex justify-center px-4 pt-[max(0.5rem,env(safe-area-inset-top))]">
      <span role="status" className="inline-flex h-7 items-center gap-1.5 rounded-full bg-alert-text px-3 text-label font-semibold text-surface shadow-card">
        <Wrench size={14} weight="fill" aria-hidden />
        Mantenimiento activo
      </span>
    </div>
  );
}
