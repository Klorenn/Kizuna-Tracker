/** The legal documents as text, shared by the web pages and the native app. A link inside a paragraph is written `[text](href)`. */
export type LegalText = { title: string; updated: string; sections: { title: string; body: string[] }[] };

/** A paragraph in pieces: plain text and its links. */
export function linkParts(paragraph: string): (string | { text: string; href: string })[] {
  return paragraph.split(/(\[[^\]]+\]\([^)]+\))/).filter(Boolean).map((p) => {
    const m = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(p);
    return m ? { text: m[1], href: m[2] } : p;
  });
}

const TERMS: LegalText["sections"] = [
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
      "Puedes borrar tu cuenta cuando quieras desde Perfil > Ajustes o en [esta página](/eliminar-cuenta). Puedes cerrar tu sesión en el mismo lugar.",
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
      "Contacto: [paukohc@proton.me](mailto:paukohc@proton.me).",
    ],
  },
];

const PRIVACY: LegalText["sections"] = [
  {
    title: "Qué datos guardamos",
    body: [
      "Al registrarte guardamos tu nombre, apellido, fecha de nacimiento, @usuario, correo, contraseña (cifrada) y zona horaria. Mientras usas la app guardamos tus hábitos, tus registros diarios, tus fotos de prueba, tus retos, las deudas anotadas y tus notificaciones.",
      "Si activas los avisos, guardamos el dato técnico que tu navegador entrega para enviártelos.",
    ],
  },
  {
    title: "Para qué usamos tu fecha de nacimiento",
    body: [
      "La usamos solo para comprobar que tienes 18 años o más. No la mostramos a otras personas.",
    ],
  },
  {
    title: "Quién ve qué",
    body: [
      "Cada hábito tiene una visibilidad: Solo yo, Amigos o Público.",
      "Solo yo: nadie más ve el hábito ni sus fotos. Amigos: tus amigos ven tu racha y tus fotos. Público: tu racha aparece en tu perfil público.",
      "Las fotos nunca son públicas. Fuera de un grupo, solo las ven tus amigos, y solo las de hábitos que no sean Solo yo. En un reto, la otra persona ve las fotos del hábito del reto.",
      "Tus retos y deudas los ven las personas que participan en ellos.",
    ],
  },
  {
    title: "Grupos",
    body: [
      "Los miembros de un grupo al que te unes ven tu nombre, tu @usuario y tu avatar. De cada reto que compartes ven los registros de cada hábito que vinculas a ese grupo: en un reto de marca, las marcas de ese hábito y las fotos solo si el reto pide foto; en un reto de cantidad, los totales diarios de ese hábito. No ven tus otros hábitos ni ningún otro dato tuyo. Pueden ser personas que no son tus amigos.",
      "Lo ven desde el día en que te unes: lo anterior a ese día sigue siendo privado, aunque vincules un hábito que ya tenías. Al salir del grupo, o si te sacan, los demás dejan de ver tus registros y fotos de inmediato. Tu nombre y tu resultado en las semanas que ya se cerraron quedan en el historial del grupo.",
      "En un reto de marca que pide foto, los demás miembros votan O o X sobre esas fotos.",
      "Un grupo público aparece en Explorar grupos. Quien no se unió ve el nombre, los retos y cuántos miembros hay, además del ícono, el color, la descripción y si el grupo está lleno. No ve nombres de miembros, el tablero ni las fotos. Las fotos nunca son públicas.",
      "Un grupo privado sigue solo por invitación: solo se entra con un enlace de invitación y no aparece en ninguna lista ni en la búsqueda.",
    ],
  },
  {
    title: "Perfil público",
    body: [
      "Tu perfil público, la página con tu @usuario, muestra tu nombre, tu @usuario y la racha de tus hábitos públicos. También muestra tu avatar: tu foto de perfil si subiste una o, si no, el gatito que elegiste. Las fotos de prueba de tus hábitos nunca se muestran. Tampoco se muestran tu fecha de nacimiento ni tu correo.",
      "Para retirar un hábito del perfil público, cambia su visibilidad a Amigos o Solo yo desde su detalle. Si no tienes hábitos públicos, tu perfil queda sin contenido.",
      "Otras personas con cuenta pueden encontrar tu nombre, tu @usuario y tu avatar en las sugerencias y en Explorar, a menos que lo desactives en Ajustes.",
    ],
  },
  {
    title: "Datos sensibles: peso y altura",
    body: [
      "Si registras tu peso o tu altura, se guardan solo para ti. No tienen opción de visibilidad: nadie más puede verlos, ni tus amigos, ni en tu perfil público, ni en el resumen de actividad, ni en las notificaciones. Tu peso y tu altura se eliminan al borrar tu cuenta.",
    ],
  },
  {
    title: "Dónde se guardan las fotos",
    body: [
      "Las fotos se guardan en un almacenamiento privado. Se comprimen y se les quitan los datos de ubicación y de cámara antes de guardarlas. Quien tiene permiso para verlas accede con un enlace temporal de unos cinco minutos.",
    ],
  },
  {
    title: "Ubicación para confirmar el gimnasio",
    body: [
      "Si eliges verificar que estás en un gimnasio, Kizuna pide tu ubicación en ese momento y la usa para comprobar que estás cerca del lugar guardado. Las coordenadas se envían solo para esa comprobación; no guardamos un historial de tu ubicación.",
    ],
  },
  {
    title: "Cookies y almacenamiento del dispositivo",
    body: [
      "Usamos una cookie de sesión para mantenerte con la sesión iniciada y una cookie llamada theme que recuerda el tema que elegiste (claro, oscuro o el del sistema). Ninguna se usa para publicidad ni seguimiento.",
      "Si instalas Kizuna como app, tu dispositivo guarda una copia de archivos estáticos (íconos, estilos y código) para que abra más rápido. No guarda tus datos ni tus fotos.",
      "Si activas los avisos, tu navegador guarda una suscripción de avisos y nosotros guardamos su dato técnico. Para quitarla, desactiva los permisos de notificaciones de Kizuna en el navegador o en los ajustes de tu dispositivo; también se borra al eliminar tu cuenta.",
    ],
  },
  {
    title: "Contraseña",
    body: [
      "Puedes restablecer tu contraseña desde Iniciar sesión. Te enviamos un enlace al correo de la cuenta.",
    ],
  },
  {
    title: "Suscripción Kizuna Plus",
    body: [
      "Las compras y pagos los procesa Google Play; Kizuna no recibe ni guarda los datos de tu tarjeta. Para activar Plus guardamos el plan, su estado y fecha de vencimiento, junto con una huella irreversible del token de compra para verificar renovaciones y restaurar el acceso.",
      "Puedes revisar o cancelar la suscripción en Google Play. Borrar tu cuenta de Kizuna no cancela los cobros de Google Play.",
    ],
  },
  {
    title: "Cómo borrar tu cuenta",
    body: [
      'Puedes solicitar la eliminación desde [esta página](/eliminar-cuenta) o desde Perfil > Ajustes. Se borran tus fotos y tus datos personales. Tus amigos conservan el historial de deudas de los retos compartidos, que aparece como "cuenta eliminada". Borrar la cuenta no cancela una suscripción activa en Google Play.',
    ],
  },
  {
    title: "Tus derechos y la Ley 21.719",
    body: [
      "Esta política busca alinearse con la Ley 21.719, sobre protección de datos personales en Chile. Tienes derecho a saber qué datos tenemos sobre ti, a corregirlos y a pedir que los borremos. El texto definitivo está pendiente de revisión legal.",
      "Contacto para ejercer tus derechos: [paukohc@proton.me](mailto:paukohc@proton.me).",
    ],
  },
];

export const LEGAL = {
  terminos: { title: "Términos de uso", updated: "19 de diciembre de 2026", sections: TERMS },
  privacidad: { title: "Política de privacidad", updated: "19 de diciembre de 2026", sections: PRIVACY },
} as const satisfies Record<string, LegalText>;
export type LegalDoc = keyof typeof LEGAL;
