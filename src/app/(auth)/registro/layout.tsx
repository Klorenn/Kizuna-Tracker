import type { Metadata } from "next";
import Link from "next/link";
import { SIGNUPS_CLOSED_ERROR } from "@/lib/app-settings";
import { readSignupsOpen } from "@/lib/app-settings.server";

// page.tsx is a client component and cannot export metadata; the root template adds " · Kizuna".
export const metadata: Metadata = { title: "Crear cuenta" };

/** Closed sign-ups (admin Ajustes) show a notice instead of the form; the action refuses too. */
export default async function RegistroLayout({ children }: { children: React.ReactNode }) {
  if (await readSignupsOpen()) return children;
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col items-center justify-center gap-4 px-5 py-12 text-center">
      <h1 className="text-heading font-semibold text-balance text-ink">{SIGNUPS_CLOSED_ERROR}</h1>
      <p className="text-body text-pretty text-muted">Si ya tienes cuenta, puedes entrar con normalidad.</p>
      <Link
        href="/login"
        className="inline-flex h-12 items-center justify-center rounded-md bg-accent px-6 text-body font-semibold text-on-accent transition-colors duration-[120ms] hover:bg-accent-hover"
      >
        Iniciar sesión
      </Link>
    </main>
  );
}
