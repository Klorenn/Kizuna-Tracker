import type { Metadata } from "next";
import { LegalPage } from "@/components/LegalPage";
import { ButtonLink } from "@/components/ui/Button";

export const metadata: Metadata = {
  title: "Eliminar cuenta",
  description: "Cómo solicitar la eliminación de una cuenta de Kizuna y sus datos personales.",
  robots: { index: false, follow: false },
};

export default function EliminarCuentaPage() {
  return (
    <LegalPage title="Eliminar cuenta" other={{ href: "/legal/privacidad", label: "Ver la política de privacidad" }}>
      <div className="flex flex-col gap-4 text-body leading-relaxed text-muted">
        <p>
          Puedes solicitar la eliminación permanente de tu cuenta de Kizuna desde la app o desde la web. Inicia sesión con la cuenta que quieres eliminar y abre <strong className="font-semibold text-ink">Perfil → Ajustes → Eliminar cuenta</strong>.
        </p>
        <p>
          Si tienes Kizuna Plus, cancela primero la suscripción en Google Play. Eliminar la cuenta de Kizuna no cancela los cobros de Google Play.
        </p>
        <p>
          La solicitud elimina tus datos personales y tus fotos. El historial de deudas de retos compartidos puede conservarse para las otras personas y mostrarse asociado a una cuenta eliminada.
        </p>
        <p>
          Si no puedes iniciar sesión, escribe a <a href="mailto:paukohc@proton.me?subject=Eliminar%20mi%20cuenta%20de%20Kizuna" className="text-accent underline underline-offset-4">paukohc@proton.me</a> desde el correo asociado a tu cuenta. Indica que quieres eliminarla; no envíes tu contraseña.
        </p>
        <ButtonLink href="/login?next=%2Fperfil%2Fajustes" className="w-fit">
          Iniciar sesión y solicitar eliminación
        </ButtonLink>
      </div>
    </LegalPage>
  );
}
