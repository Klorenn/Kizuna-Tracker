import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthTopBar } from "@/components/auth/AuthTopBar";
import { KanjiWatermark } from "@/components/auth/KanjiWatermark";
import { StepTitle } from "@/components/auth/StepTitle";
import { ConfirmRecoveryForm } from "./ConfirmRecoveryForm";

export const metadata: Metadata = { title: "Recuperar contraseña", robots: { index: false, follow: false }, referrer: "no-referrer" };

const TOKEN = /^[A-Za-z0-9_-]{16,200}$/;

/**
 * Where the recovery email lands (via /auth/recover). The link is only used when the person taps
 * the button: a mail scanner that merely opens the page does not spend the one-time link, and it
 * works in whatever browser the mail app opens (it does not depend on where the reset was asked).
 */
export default async function ConfirmRecoveryPage({ searchParams }: { searchParams: Promise<{ token_hash?: string | string[] }> }) {
  const raw = (await searchParams).token_hash;
  const token = typeof raw === "string" && TOKEN.test(raw) ? raw : null;
  if (!token) redirect("/recuperar?error=enlace");
  return (
    <main className="relative isolate mx-auto flex min-h-dvh w-full max-w-md flex-col gap-4 px-5 pb-[max(env(safe-area-inset-bottom),24px)]">
      <KanjiWatermark />
      <AuthTopBar backHref="/login" />
      <StepTitle title="Recupera tu contraseña" subtitle="Toca continuar para elegir una contraseña nueva." />
      <ConfirmRecoveryForm token={token} />
    </main>
  );
}
