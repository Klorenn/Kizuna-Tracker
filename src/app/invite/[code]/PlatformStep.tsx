"use client";

import { AndroidLogo, AppleLogo, ArrowRight, Check } from "@phosphor-icons/react";
import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { InstallSteps } from "@/components/InstallSteps";

type Choice = "ios" | "android" | "web";
const STORAGE_KEY = "kizuna.invite.platform";

/**
 * The step right after creating your account (or signing in) from a friend invite: ask where
 * you'll use Kizuna. iPhone shows the home-screen install steps; Android goes straight to /beta
 * (the tester install). The choice is remembered, so coming back from /beta lands on accepting
 * the invitation instead of asking again. The accept form (server-rendered children) only shows
 * once a platform was picked — "web" is the no-install path.
 */
export function PlatformStep({ code, children }: { code: string; children: ReactNode }) {
  const [choice, setChoice] = useState<Choice | null>(null);
  const betaHref = `/beta?next=${encodeURIComponent(`/invite/${code}`)}`;

  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved === "ios" || saved === "android" || saved === "web") setChoice(saved);
    } catch {
      // storage unavailable (private mode): just ask again
    }
  }, []);

  function pick(next: Choice) {
    setChoice(next);
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // remember-for-next-time is best-effort only
    }
  }

  const optionClass = (active: boolean) =>
    `flex min-h-20 flex-col items-center justify-center gap-1 rounded-lg border px-3 py-3 text-center transition-colors duration-[120ms] ${
      active ? "border-[1.5px] border-accent bg-accent-soft text-accent" : "border-line bg-surface text-ink hover:bg-field"
    }`;

  return (
    <div className="flex w-full flex-col gap-3">
      <div className="flex flex-col gap-1 text-center">
        <p className="text-body font-medium text-ink">¿Desde dónde usarás Kizuna?</p>
        <p className="text-small text-muted">Elige tu celular para tener la app en tu pantalla de inicio.</p>
      </div>

      <div className="grid grid-cols-2 gap-2" role="group" aria-label="Elige tu plataforma">
        <button type="button" onClick={() => pick("ios")} aria-pressed={choice === "ios"} className={optionClass(choice === "ios")}>
          <AppleLogo size={26} weight="regular" aria-hidden />
          <span className="text-body font-medium">iPhone</span>
          <span className="text-small opacity-80">iOS</span>
        </button>
        <Link
          href={betaHref}
          onClick={() => pick("android")}
          aria-label="Android: instalar como tester"
          className={optionClass(choice === "android") + " no-underline"}
        >
          <AndroidLogo size={26} weight="regular" aria-hidden />
          <span className="text-body font-medium">Android</span>
          <span className="text-small opacity-80">Ser tester</span>
        </Link>
      </div>

      {choice === "ios" ? (
        <div className="flex flex-col gap-3">
          <InstallSteps />
          <p className="text-center text-small text-muted">Cuando la tengas en tu inicio, acepta la invitación aquí abajo.</p>
        </div>
      ) : null}
      {choice === "android" ? (
        <p className="flex items-start gap-1.5 text-small text-muted">
          <Check size={16} weight="bold" aria-hidden className="mt-px shrink-0 text-accent" />
          <span>
            Elegiste Android. Sigue los pasos de <Link href={betaHref} className="font-medium text-accent underline underline-offset-4">la prueba como tester</Link> y
            vuelve aquí para aceptar a tu amigo.
          </span>
        </p>
      ) : null}

      {choice !== null ? (
        children
      ) : (
        <button type="button" onClick={() => pick("web")} className="inline-flex min-h-11 items-center justify-center gap-1 text-small font-medium text-accent">
          Seguiré en la web <ArrowRight size={16} weight="regular" aria-hidden />
        </button>
      )}
    </div>
  );
}
