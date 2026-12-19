import { LegalBody, type LegalSection } from "@/components/LegalPage";
import Link from "next/link";

export const TERMS_TITLE = "Términos de uso";

const SECTIONS: LegalSection[] = [
    {
      title: "Qué es Kizuna",
      body: [
        "Kizuna es una app para llevar rachas de hábitos y proponer retos entre amigos. Al crear una cuenta aceptas estos términos y la política de privacidad.",
      ],
    },
    {
      title: "Quién puede usarla",
      body: [
        "Kizuna es solo para personas mayores de 18 años. Te pedimos tu fecha de nacimiento al registrarte para comprobarlo. Si no cumples la edad mínima, no puedes crear una cuenta.",
      ],
    },
    {
      title: "Retos, multas y deudas",
      body: [
        "Un reto es un acuerdo entre tú y un amigo. La multa y su monto los fijan ustedes. Kizuna solo anota quién debe a quién; es un registro de cuentas entre amigos.",
        "Kizuna no es parte de las deudas. No garantiza que se paguen ni se cobren, no procesa pagos, no recibe ni guarda dinero, y no intermedia entre las personas. Si hay una deuda, se paga fuera de la app, de común acuerdo.",
        "Marcar una deuda como pagada es solo una anotación. Cualquier desacuerdo debes resolverlo directamente con tu amigo.",
      ],
    },
    {
      title: "Fotos de prueba",
      body: [
        "Algunos hábitos y retos piden una foto tomada en el momento. Debes subir solo fotos tuyas, de tu hábito, y que no muestren a otras personas sin su permiso.",
        "Tus amigos pueden rechazar una foto durante las 24 horas siguientes si no corresponde al hábito. Pasado ese plazo, la foto queda aprobada.",
      ],
    },
    {
      title: "Grupos",
      body: [
        "Un grupo reúne hasta 50 personas con uno o más retos en común, de marca o de cantidad. No hace falta que sean tus amigos. Un grupo público aparece en Explorar grupos: quien no se unió ve solo el nombre, los retos y cuántos miembros hay, además del ícono, el color, la descripción y si el grupo está lleno. No ve nombres de miembros, el tablero ni las fotos. Las fotos nunca son públicas. Un grupo privado no aparece en ninguna lista: solo se entra con un enlace de invitación.",
        "Al unirte eliges un hábito para cada reto del grupo: los demás miembros verán tus registros de esos hábitos desde el día en que te unes, los totales diarios de los hábitos de cantidad, y las fotos solo de los retos de marca que piden foto, además de tu nombre, tu @usuario y tu avatar. En un reto de marca que pide foto, los demás miembros votan O o X sobre esas fotos. Súbelas solo si estás de acuerdo con eso y respeta a las demás personas del grupo.",
        "Puedes salir cuando quieras; tus hábitos siguen siendo tuyos. Quienes administran el grupo pueden sacar a un miembro.",
        "La multa de un grupo es un acuerdo entre sus miembros. Kizuna solo registra lo que cada persona debe al fondo del grupo y quién lo marcó como pagado: no cobra, no guarda, no transfiere ni garantiza dinero y no es parte de ese acuerdo.",
      ],
    },
    {
      title: "Tu cuenta",
      body: [
        "Eres responsable de tu contraseña y de lo que ocurra con tu cuenta. Si la olvidas, pide un enlace de restablecimiento en Iniciar sesión.",
        <>Puedes borrar tu cuenta cuando quieras desde Perfil &gt; Ajustes o en <Link href="/eliminar-cuenta" className="text-accent underline underline-offset-4">esta página</Link>. Puedes cerrar tu sesión en el mismo lugar.</>,
      ],
    },
    {
      title: "Uso adecuado",
      body: [
        "No uses Kizuna para acosar, engañar a otras personas o subir contenido ilegal. Podemos suspender cuentas que incumplan estas reglas.",
      ],
    },
    {
      title: "Kizuna Plus",
      body: [
        "Kizuna Plus ofrece estadísticas avanzadas, opciones adicionales de personalización y exportación de registros mediante una suscripción mensual o anual. Google Play muestra el precio final y el período antes de confirmar la compra.",
        "La prueba gratis de un mes está disponible para cuentas que cumplan los requisitos de Google Play. Al terminar la prueba, la suscripción se renueva automáticamente al precio mostrado en Google Play, salvo que la canceles antes. Puedes gestionar o cancelar la suscripción desde Google Play. Eliminar tu cuenta de Kizuna no cancela la suscripción.",
      ],
    },
    {
      title: "Cambios y contacto",
      body: [
        "Podemos actualizar estos términos. Si el cambio es importante, te avisaremos en la app.",
        <>Contacto: <a href="mailto:paukohc@proton.me" className="text-accent underline underline-offset-4">paukohc@proton.me</a>.</>,
      ],
    },
  ];

/** Legal text without page chrome: shared by /legal/terminos and the in-app sheet. */
export function TermsContent() {
  return <LegalBody updated="19 de diciembre de 2026" sections={SECTIONS} />;
}
