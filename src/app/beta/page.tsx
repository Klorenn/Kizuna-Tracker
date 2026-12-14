import type { Metadata } from "next";
import { LegalPage } from "@/components/LegalPage";
import { ButtonLink } from "@/components/ui/Button";
import { safeNextPath } from "@/lib/supabase/public-paths";

const TITLE = "Prueba Kizuna en Android";
const DESCRIPTION = "Únete a la prueba de Kizuna en Google Play en dos pasos y empieza a sumar rachas con tus amigos.";
const CARD_ALT = "Kizuna Tracker: rachas y retos con tus amigos.";

// This is the link people paste in chats, so it carries its own card. A page-level `openGraph` replaces
// the root layout's whole object: the site name, locale and the root card images are stated again here.
export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  robots: { index: false, follow: false },
  alternates: { canonical: "/beta" },
  openGraph: {
    type: "website",
    siteName: "Kizuna",
    locale: "es_CL",
    url: "/beta",
    title: TITLE,
    description: DESCRIPTION,
    images: [{ url: "/opengraph-image.png", width: 1200, height: 630, alt: CARD_ALT }],
  },
  twitter: {
    card: "summary_large_image",
    title: TITLE,
    description: DESCRIPTION,
    images: [{ url: "/twitter-image.png", alt: CARD_ALT }],
  },
};

const GROUP_URL = "https://groups.google.com/g/kizuna-tester";
const OPT_IN_URL = "https://play.google.com/apps/testing/com.kizunatracker.app";

/**
 * Public: the one link to share so friends join the Play closed test (Google group, then opt in and install).
 * Arriving from a friend invite (`?next=/invite/<code>`), a way back to accept it shows at the end.
 */
export default async function BetaPage({ searchParams }: { searchParams?: Promise<{ next?: string }> }) {
  const { next } = (await searchParams) ?? {};
  const backToInvite = safeNextPath(next);
  const hasInviteReturn = backToInvite.startsWith("/invite/");
  return (
    <LegalPage title="Prueba Kizuna en Android" other={{ href: "/", label: "Ir a Kizuna en la web" }}>
      <div className="flex flex-col gap-5 text-body leading-relaxed text-muted">
        <p>
          Usa en los dos pasos <strong className="font-semibold text-ink">la misma cuenta de Google que tienes en la Play Store</strong> del celular.
        </p>
        <section className="flex flex-col gap-2">
          <h2 className="text-[17px] font-semibold tracking-[-0.02em] text-ink">1. Únete al grupo de testers</h2>
          <p>Toca <strong className="font-semibold text-ink">Unirse al grupo</strong> y vuelve a esta página.</p>
          <ButtonLink href={GROUP_URL}>Unirme al grupo</ButtonLink>
        </section>
        <section className="flex flex-col gap-2">
          <h2 className="text-[17px] font-semibold tracking-[-0.02em] text-ink">2. Acepta la prueba e instala</h2>
          <p>
            Toca <strong className="font-semibold text-ink">Convertirse en tester</strong> y después <strong className="font-semibold text-ink">Descargar en Google Play</strong>.
          </p>
          <ButtonLink href={OPT_IN_URL}>Aceptar e instalar</ButtonLink>
        </section>
        <p>
          Si Google Play dice que no encuentra la app, espera unos minutos y vuelve a intentarlo. Revisa también que la Play Store tenga abierta la misma cuenta.
        </p>
        {hasInviteReturn ? (
          <section className="flex flex-col gap-2">
            <h2 className="text-[17px] font-semibold tracking-[-0.02em] text-ink">¿Ya eres tester?</h2>
            <p>Vuelve para aceptar la invitación de tu amigo y empezar a sumar rachas juntos.</p>
            <ButtonLink href={backToInvite}>Volver a aceptar la invitación</ButtonLink>
          </section>
        ) : null}
      </div>
    </LegalPage>
  );
}
