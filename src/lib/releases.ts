/**
 * Release notes ("Novedades"): what changed in each version, written for the people who use the app.
 * Shown in Ajustes > Novedades and, with the internal notes, in the admin panel.
 *
 * To publish a release, add an entry at the TOP of RELEASES (newest first) in the same commit as the
 * change. Versions started at 0.0.1 and go up by one in the last number with every entry (0.0.4 ->
 * 0.0.5), whatever its size; `kind` only says whether it reads as a new version or a mini change.
 * tests/unit/releases.test.ts checks the order and the shape.
 */
export type ReleaseKind = 'version' | 'mini'
export type ChangeType = 'new' | 'improved' | 'fixed'

export type ReleaseChange = { type: ChangeType; text: string }

export type Release = {
  /** Three numbers, e.g. "0.0.4". */
  version: string
  /** Day it went out (yyyy-MM-dd). */
  date: string
  kind: ReleaseKind
  /** One short line naming the release. */
  title: string
  changes: ReleaseChange[]
  /** Notes for the team only (migrations, things to watch). Never shown outside the admin panel. */
  internal?: string[]
}

export const RELEASE_KIND_LABEL: Readonly<Record<ReleaseKind, string>> = {
  version: 'Nueva versión',
  mini: 'Mini cambio',
}

export const CHANGE_TYPE_LABEL: Readonly<Record<ChangeType, string>> = {
  new: 'Nuevo',
  improved: 'Mejora',
  fixed: 'Arreglo',
}

export const RELEASES: readonly Release[] = [
  {
    version: '0.0.20',
    date: '2026-12-30',
    kind: 'version',
    title: 'Registros y ajustes sin conexión en Android',
    changes: [
      { type: 'new', text: 'En la app de Android, anota tiempo, lectura, salidas, series y entrenamientos sin conexión. Se guardan en el teléfono y se envían solos, en el día en que los hiciste.' },
      { type: 'new', text: 'Tus avisos, la hora de recordatorio, tu nombre, tu avatar, tu peso y tu altura también se cambian sin conexión.' },
      { type: 'improved', text: 'Los bloques de Pomodoro terminados se envían aunque no vuelvas a abrir la app.' },
    ],
    internal: [
      'Sin migraciones. Las sumas (tiempo y salidas) guardan lo que había en el servidor antes del primer intento, para no contarse dos veces.',
      'Siguen pidiendo internet: crear libros, títulos, ejercicios y rutinas, la zona horaria, la foto de perfil, el widget, Kizuna Plus y borrar la cuenta.',
    ],
  },
  {
    version: '0.0.19',
    date: '2026-12-29',
    kind: 'version',
    title: 'La app de Android, ahora nativa',
    changes: [
      { type: 'new', text: 'Todas las pantallas de la app de Android son nativas: abren al instante con lo último que viste y se actualizan solas por detrás.' },
      { type: 'new', text: 'Marca tus hábitos, pasos, cantidades y fotos sin conexión. Se envían solos cuando vuelve internet, incluso con la app cerrada.' },
      { type: 'improved', text: 'El teclado, los calendarios, la cámara y el mapa son los del teléfono.' },
    ],
    internal: [
      'La app ya no lleva WebView. Lee directo de Supabase y escribe por /api/m/action, que ejecuta las mismas server actions de la web con el JWT de la persona.',
      'Orden de salida: primero desplegar la web con las rutas /api/m/* nuevas, después publicar el APK.',
      'El tema, el color y el fondo se guardaban en el WebView: en la app hay que elegirlos otra vez.',
      'Los registros con detalle (tiempo, lectura, salidas, entrenamiento) siguen necesitando internet.',
    ],
  },
  {
    version: '0.0.18',
    date: '2026-12-20',
    kind: 'mini',
    title: 'Pestañas más rápidas',
    changes: [
      { type: 'improved', text: 'Al cambiar de pestaña, la app responde más rápido.' },
      { type: 'fixed', text: 'En la app, al llegar arriba del todo ya no aparece el rebote de recarga.' },
    ],
    internal: [
      'Nativo 1.1.15 (versionCode 21): se quitó el redibujado que movía el WebView al cambiar de pestaña.',
      'Web: prefetch de las cinco pestañas, staleTimes 180, data-native sin overscroll, y ShellWarmup espera 1800 ms.',
    ],
  },
  {
    version: '0.0.17',
    date: '2026-12-19',
    kind: 'mini',
    title: 'La pantalla ya no se apaga al cambiar de pestaña',
    changes: [
      { type: 'fixed', text: 'Al cambiar de pestaña, la app ya no se pone negra un momento.' },
    ],
    internal: [
      'Nativo 1.1.14 (versionCode 20): el WebView ya no baja a opacidad 0 en el redibujado de Android.',
    ],
  },
  {
    version: '0.0.16',
    date: '2026-12-19',
    kind: 'version',
    title: 'Pestañas sin conexión y solicitudes de amistad',
    changes: [
      { type: 'improved', text: 'Sin conexión, Amigos, Retos, Resumen y Perfil abren la copia que ya quedó guardada en el teléfono.' },
      { type: 'improved', text: 'Mientras hay red, la app deja listas esas pestañas para la próxima vez que no haya señal.' },
      { type: 'fixed', text: 'Una solicitud de amistad abre Amigos en Solicitudes, con Aceptar y Rechazar a la vista.' },
      { type: 'fixed', text: 'Si la solicitud ya se aceptó o ya no está, el aviso lo dice y no deja un botón que no sirve.' },
    ],
    internal: [
      'Nativo 1.1.13 (versionCode 19): NetInfo marca __KIZUNA_OFFLINE__, SHELL_WARM_JS guarda las cinco pestañas, y Hoy offline vuelve a Hoy nativo.',
      'Se quitaron loading.tsx de las pestañas para que el HTML cacheado sea la pantalla completa. ShellWarmup pide Accept: text/html.',
    ],
  },
  {
    version: '0.0.15',
    date: '2026-12-19',
    kind: 'version',
    title: 'Grupos públicos y Explorar grupos',
    changes: [
      { type: 'new', text: 'Un grupo puede ser público y aparecer en Explorar grupos. Quien no se unió ve el nombre, los retos y cuántos miembros hay.' },
      { type: 'new', text: 'Puedes unirte a un grupo público sin enlace de invitación, si hay lugar.' },
      { type: 'improved', text: 'Quienes administran el grupo pueden pasarlo de privado a público, o al revés. Un grupo privado sigue solo por invitación y no aparece en ninguna lista.' },
      { type: 'improved', text: 'La privacidad y los términos ahora dicen qué ve quien no se unió a un grupo público. Las fotos nunca son públicas.' },
    ],
    internal: [
      'Paso 2 de grupos: visibility, explore_groups, group_public_preview y join_public_group.',
      'La vista pública vive en /grupos/[id]/vista. /grupos/[id] sigue 404 para quien no es miembro.',
    ],
  },
  {
    version: '0.0.14',
    date: '2026-12-19',
    kind: 'version',
    title: 'Varios retos en un grupo y metas diarias',
    changes: [
      { type: 'new', text: 'Un grupo puede tener varios retos: marcas de la semana o una meta diaria de cantidad, como 1 flexión por día.' },
      { type: 'new', text: 'Al unirte eliges un hábito para cada reto. El tablero muestra cada reto, y en cantidad ves el total de hoy.' },
      { type: 'improved', text: 'Quienes administran el grupo pueden añadir, cambiar o archivar un reto. El cambio aplica desde el lunes.' },
      { type: 'improved', text: 'La privacidad y los términos ahora dicen qué ven los miembros de cada hábito vinculado, incluidos los totales de cantidad.' },
    ],
    internal: [
      'Paso 1 de grupos con varios retos. Los grupos siguen solo por invitación hasta el paso público.',
      'El copy legal nombra el voto O o X en fotos de retos de marca que piden foto. El voto en el muro queda para las tareas de foto.',
    ],
  },
  {
    version: '0.0.13',
    date: '2026-12-18',
    kind: 'mini',
    title: 'Administradores del grupo y Hoy sin conexión',
    changes: [
      { type: 'new', text: 'En un grupo, Administración tiene Administradores: puedes nombrar o quitar hasta 3.' },
      {
        type: 'fixed',
        text: 'Sin conexión, la app abre lo último que ya habías visto, y en Hoy puedes marcar hábitos, sumar y marcar pasos.',
      },
    ],
    internal: [
      'set_group_admin ya existía. La edición de retos sigue fuera: producción no tiene update_challenge (migración 20261217172334).',
      'Nativo 1.1.11: Hoy web con red; sin red, Hoy nativo si hay snapshot. Shell HTML en MMKV. onLoad de Android antes de onError no cuenta como pintura (PAINT_CONFIRM_MS).',
    ],
  },
  {
    version: '0.0.12',
    date: '2026-12-18',
    kind: 'mini',
    title: 'Hábitos con foto y admin más claro',
    changes: [
      { type: 'fixed', text: 'Puedes editar un hábito y pedirle foto aunque se haya creado sin ella.' },
      { type: 'improved', text: 'El panel de admin en el teléfono muestra cuántos reportes y errores hay, y se puede buscar una cuenta desde el resumen.' },
      { type: 'improved', text: 'La cámara pide la resolución más alta que el teléfono ofrece, para que la foto no se quede borrosa.' },
    ],
  },
  {
    version: '0.0.11',
    date: '2026-12-16',
    kind: 'version',
    title: 'Hoy más claro, offline de verdad y login arreglado',
    changes: [
      { type: 'fixed', text: 'La app de Android vuelve a dejar iniciar sesión (fallaba en 1.1.8).' },
      { type: 'improved', text: 'En Hoy lo primero son tus hábitos; gym y tipados se marcan al toque.' },
      { type: 'improved', text: 'Sin red: marcas, pasos y sumas se guardan; foto queda pendiente hasta volver.' },
      { type: 'improved', text: 'Amigos muestra la actividad primero; Retos y Resumen ponen lo urgente arriba.' },
      { type: 'improved', text: 'La cámara saca fotos más nítidas y puede usar el flash si el teléfono lo permite.' },
      { type: 'fixed', text: 'El panel de admin en el teléfono ya no se corre de lado.' },
    ],
    internal: [
      'App nativa 1.1.10 (versionCode 16) @kl0renn/kizuna: env fkpm assert; UI/UX salto + offline foto pendiente + gym one-tap.',
      '1.1.8 typo Supabase fkps; 1.1.9 login fix; 1.1.10 empaqueta cámara HD + orden pantallas + admin nav.',
    ],
  },
  {
    version: '0.0.10',
    date: '2026-12-16',
    kind: 'mini',
    title: 'Aviso más claro cuando no hay señal',
    changes: [
      {
        type: 'improved',
        text: 'El aviso de sin conexión es más corto, y en Hoy te dice cuántos cambios esperan a la señal.',
      },
    ],
    internal: [
      'OFFLINE_COPY.bannerOffline ~1 línea; pendingSyncCopy en Hoy (check + pasos + sumas).',
      'Login nativo: OFFLINE_ERROR con next step (revisa tu red); 401 sigue el copy del servidor.',
    ],
  },
  {
    version: '0.0.9',
    date: '2026-12-16',
    kind: 'mini',
    title: 'Marca los pasos de tus hábitos sin conexión',
    changes: [
      {
        type: 'new',
        text: 'Sin conexión también puedes marcar o desmarcar los pasos de un hábito; se guardan solos al volver la señal, igual que los hábitos simples y las sumas.',
      },
    ],
    internal: [
      'Ciclo offline 3 (mutation queue): cola kizuna:offline-items (check/uncheck por habitId+itemId+day); OfflineSync flushea items → checkItem/uncheckItem; hydrate aplica pending items; clear en logout.',
      'Foto de hábito sigue solo online (needsNetwork); encolar blob en WebView es frágil. Logs tipados cardio/watch/gym siguen assertOnline.',
      'Solo se envían pasos del día local de hoy (el RPC no lleva día); entradas viejas se descartan al flush.',
    ],
  },
  {
    version: '0.0.8',
    date: '2026-12-15',
    kind: 'mini',
    title: 'Ciudades japonesas y más fondos',
    changes: [
      { type: 'new', text: '14 fondos nuevos: una categoría de ciudades japonesas con siete grabados de Hiroshige, cuatro minimalistas y tres abstractos.' },
      { type: 'new', text: 'Con Kizuna Plus puedes elegir entre 8 íconos para la app en tu pantalla de inicio. Llega con la próxima actualización de la app de Android.' },
    ],
    internal: [
      'Panel de admin en el teléfono: las secciones pasan a una barra inferior, como las pestañas de la app.',
      'App nativa 1.1.5 (versionCode 11): offline Hoy + íconos Plus. 1.1.6 (12): soft-fail goBack. 1.1.7 (13): soft-fail con grace/navOk + shell app-wide — crash on open en @kl0renn/kizuna sin EXPO_PUBLIC_*/GOOGLE_SERVICES_JSON. 1.1.8 (14): EAS env restaurado + assert en build.',
      'App nativa 1.1.5: al abrir sin conexión carga Hoy con las cookies y la copia offline de la web (antes mostraba Sin conexión). Solo si ese usuario ya abrió la app con internet en ese teléfono. La carga offline no manda X-Kizuna-Native (ese header en Android podía saltarse el service worker) y usa cacheMode LOAD_CACHE_ELSE_NETWORK.',
      'Fondo tras logout nativo: el wipe de cookies borra `bg`; el espejo kizuna:bg en localStorage (RestoreBackground) lo vuelve a poner al entrar. La foto propia sigue solo en el teléfono (kizuna:bg-photo), sin sync a cuenta.',
      'Ciclo offline 1 (shell): SW cachea las 5 pestañas (kizuna-shell, NetworkFirst); BottomNav hard-nav offline; quantity en localStorage (+ migrate session); copy/banner needs-network; nativo soft-fail con goBack sin matar el shell. Deploy web + APK 1.1.6.',
      'Ciclo offline 2 (data cache): snapshot tipado de Hoy en localStorage (kizuna:today-snapshot); captura online; hidrata offline + cola check/quantity; banner «Datos de …» / otro día; clear en logout.',
      'Shell offline extendido: también /perfil/ajustes, /perfil/ajustes/novedades, /perfil/comentarios; OfflineLink hard-nav en Perfil/Ajustes/ListRow para pegarle al matcher navigate del SW.',
      'Soft-fail nativo: si onError llega con la ruta shell ya en cache (carrera/timing), no goBack ni overlay fatal; goBack solo si esa nav no pinta tras una gracia corta.',
      'Shell offline app-wide: SHELL_PATHS cubre hábitos/retos/resumen/mapa/metas/deudas/grupos/notificaciones/etc. + patrones dinámicos (/habitos/:id, /retos/:id, …); OfflineLink en ButtonLink/TopBar/nav compartida y páginas (app); banner: mirar lo ya abierto.',
    ],
  },
  {
    version: '0.0.7',
    date: '2026-12-15',
    kind: 'mini',
    title: 'Recuperar la contraseña funciona desde cualquier navegador',
    changes: [
      { type: 'fixed', text: 'El enlace para recuperar la contraseña ahora funciona aunque el correo se abra en otro navegador o fuera de la app.' },
      { type: 'improved', text: 'Si el enlace venció, la pantalla lo dice y te deja pedir otro.' },
      { type: 'fixed', text: 'Archivar o eliminar un hábito que está en un grupo o reto ahora explica por qué no se puede y qué hacer, en vez de un error genérico.' },
      { type: 'new', text: 'Tus hábitos archivados a un toque: al final de Hoy aparece un enlace para verlos, recuperarlos o eliminarlos.' },
      { type: 'improved', text: 'El color que eliges tiñe mucho más la app, sobre todo en el tema oscuro.' },
      { type: 'new', text: 'La app avisa cuando te quedas sin conexión y también cuando la recuperas.' },
      { type: 'improved', text: 'Los fondos se eligen en una galería propia, por categorías, en vez de una lista larga en Ajustes.' },
      { type: 'improved', text: 'Al registrarte con un correo que ya tiene cuenta, la app lo dice claro: una cuenta por correo.' },
    ],
    internal: [
      'Requiere cambiar la plantilla "Reset password" en Supabase: {{ .SiteURL }}/auth/recover?token_hash={{ .TokenHash }}&type=recovery. Sin eso, el correo sigue usando el enlace antiguo.',
      'El enlace abre /recuperar/confirmar y solo se gasta al tocar Continuar (los escáneres de correo no lo consumen).',
      'archiveHabit y deleteHabit registran el error real en los logs del servidor.',
      'App nativa: el login tiene "Olvidé mi contraseña" (abre /recuperar en el navegador). Llega con la próxima versión de la app (APK), no con el deploy web.',
      'El registro ya no oculta si un correo está registrado (decisión del dueño): mensaje explícito.',
    ],
  },
  {
    version: '0.0.6',
    date: '2026-12-15',
    kind: 'version',
    title: 'Marca tus hábitos sin conexión y encuadra tus fotos con los dedos',
    changes: [
      { type: 'new', text: 'Sin conexión: la pantalla de Hoy abre igual y puedes marcar tus hábitos simples; se guardan solos al volver la señal.' },
      { type: 'new', text: 'Al poner una foto de perfil o de fondo eliges Cámara o Galería desde la app y la encuadras con los dedos: arrastra para moverla y pellizca para acercar.' },
      { type: 'improved', text: 'El color que eliges se nota mucho más en toda la app.' },
    ],
    internal: [
      'Sin conexión: el service worker guarda solo la página de Hoy (cache kizuna-home, una entrada, se borra al cerrar sesión). Las marcas esperan en localStorage (kizuna:offline-checkins) y OfflineSync las envía.',
      'Sin conexión no cubre hábitos con foto, pasos, cantidad ni registros, ni otras pantallas.',
      'El encuadre de fondo sustituye a los deslizadores de zoom y posición.',
      'Panel de admin: cabecera móvil más simple, pestañas compactas y un velo sobre el fondo para que se lea.',
      'En la app Android, Elegir de la galería sigue abriendo el selector del sistema: cambiarlo requiere una versión nueva de la app.',
    ],
  },
  {
    version: '0.0.5',
    date: '2026-12-14',
    kind: 'version',
    title: 'Muchos más fondos: grabados japoneses, abstractos y minimalistas',
    changes: [
      { type: 'new', text: 'Nueve grabados japoneses clásicos de Hokusai y Hiroshige como fondo, entre ellos La gran ola y el Fuji rojo (Kizuna Plus).' },
      { type: 'new', text: 'Fondos abstractos (Prisma, Ondas, Facetas) y minimalistas (Círculo, Arco, Diagonal) que toman tu color (Kizuna Plus).' },
      { type: 'new', text: 'Nuevo fondo gratis para todos: Horizonte.' },
      { type: 'new', text: 'Tú decides cuánto se ve el fondo: un deslizador de 10% a 100% (hasta 80% gratis, el resto con Kizuna Plus).' },
    ],
    internal: [
      'Grabados: public/backgrounds/*.webp y thumb/, de dominio público (The Met, Open Access); crédito visible en Ajustes > Fondo.',
      'El service worker cachea /backgrounds/ como recurso estático.',
      'La cookie bg_strength ahora guarda un porcentaje; suave/normal/intenso se leen como 50/80/100.',
      'Abstractos: usan colores relativos de CSS (oklch from); en navegadores antiguos esas manchas no se pintan.',
    ],
  },
  {
    version: '0.0.4',
    date: '2026-12-14',
    kind: 'version',
    title: 'Tu propio color, más color en toda la app y fondos a tu medida',
    changes: [
      { type: 'new', text: 'Color personalizado: elige cualquier color para la app y guarda tus favoritos (Kizuna Plus).' },
      { type: 'improved', text: 'El color que eliges ahora se nota en toda la app: el fondo, los campos y las líneas toman su tono.' },
      { type: 'new', text: 'Elige cuánta transparencia tienen botones y tarjetas, en cinco niveles (Kizuna Plus).' },
      { type: 'new', text: 'Tu foto de fondo se puede mover y acercar, y la app te sugiere el tamaño ideal.' },
    ],
    internal: [
      'Sin migración. Color personalizado y guardados: cookies color_custom y color_saved, por dispositivo.',
      'La foto de fondo y su encuadre viven solo en el localStorage del teléfono; nunca se suben.',
      'La cookie surface ahora guarda un nivel (0 a 80); los valores antiguos solida/cristal se siguen leyendo.',
      'El tinte de color está al final de tokens.css (--base-* repite los neutros de cada tema).',
    ],
  },
  {
    version: '0.0.3',
    date: '2026-12-14',
    kind: 'version',
    title: 'Personalización: fondos japoneses, más color y botones translúcidos',
    changes: [
      { type: 'new', text: 'Seis fondos japoneses con Kizuna Plus: Seigaiha, Asanoha, Shippō, Sakura, Asahi y Fuji.' },
      { type: 'new', text: 'Elige la intensidad del color del fondo: suave, normal o intenso (intenso con Kizuna Plus).' },
      { type: 'new', text: 'Botones y tarjetas translúcidos, que dejan ver tu fondo (Kizuna Plus).' },
      { type: 'improved', text: 'Los fondos se ven con más color que antes.' },
      { type: 'new', text: 'Novedades: en Ajustes ves qué cambió en cada versión.' },
      { type: 'improved', text: 'Al compartir el enlace para probar Kizuna en Android, el chat muestra una tarjeta con título e imagen.' },
    ],
    internal: [
      'Sin migración: fondo, intensidad y superficie son cookies por dispositivo (bg, bg_strength, surface).',
      'Los motivos japoneses son SVG generados dentro de globals.css y toman el color elegido.',
      'Las notas viven en src/lib/releases.ts: cada cambio que se publique añade su entrada arriba.',
      'Open Graph y Twitter card propios en /beta (antes heredaba el título genérico de la portada).',
      'Admins: siempre tienen Kizuna Plus (regalo sin fecha de fin creado automáticamente en plus_grants, motivo "Admin").',
      'Admins: franja "Ver panel de administración" arriba en la app, ocultable; se recupera en Ajustes > Administración.',
      'Admin > Ajustes > Apariencia: tema, color, fondo, intensidad y translúcidos también en el panel.',
      'Quitar a alguien de ADMIN_USER_IDS no le quita el Plus: hay que revocar el regalo desde el panel.',
    ],
  },
  {
    version: '0.0.2',
    date: '2026-12-14',
    kind: 'version',
    title: 'Zoom en la cámara, fecha de inicio y fondos',
    changes: [
      { type: 'new', text: 'Cámara: pellizca o usa el botón 1x para acercar, y toca la pantalla para enfocar (si tu teléfono lo permite).' },
      { type: 'new', text: 'Elige cuándo empieza un hábito. Hasta ese día espera en Programados, sin contar para tu racha.' },
      { type: 'new', text: 'Fondos para la app en Ajustes > Fondo: cuatro gratis, y cuatro más y tu propia foto con Kizuna Plus.' },
      { type: 'new', text: 'Borra notificaciones una por una o todas a la vez.' },
      { type: 'improved', text: 'Un aviso te dice cuando te quedas sin conexión.' },
    ],
    internal: [
      'Migración 20261214120000_habit_start_date (habits.starts_on, schedule_habit, activate_due_habits).',
      'El cron de recordatorios ahora activa los hábitos programados antes de enviar nada.',
      'Pedido por testers: @fairysofi (cámara, fondos) y @vindmester (fecha de inicio, notificaciones, conexión).',
      'Pendiente: modo sin conexión real. El service worker no guarda páginas con sesión a propósito.',
    ],
  },
  {
    version: '0.0.1',
    date: '2026-12-10',
    kind: 'version',
    title: 'Rachas, recordatorios y amigos',
    changes: [
      { type: 'new', text: 'Hábitos en días fijos de la semana y congelación automática de la racha.' },
      { type: 'new', text: 'Recordatorio propio para cada hábito, a la hora que elijas.' },
      { type: 'new', text: 'Ordena tus hábitos en Hoy.' },
      { type: 'new', text: 'Reacciona a lo que marcan tus amigos y dales un toque si les falta un hábito.' },
      { type: 'new', text: 'Exporta tus registros en CSV desde la web.' },
      { type: 'improved', text: 'Puedes apagar el recordatorio diario desde Ajustes.' },
      { type: 'fixed', text: 'Recordatorios duplicados y avisos que no llegaban a quienes solo usan la app.' },
    ],
  },
]

/** The newest release (the list is newest first). */
export function latestRelease(): Release {
  return RELEASES[0]
}

/** "1.2.0" -> [1, 2, 0]; null when it is not three dot-separated numbers. */
export function parseVersion(v: string): [number, number, number] | null {
  const m = /^(\d+)\.(\d+)\.(\d+)$/.exec(v)
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null
}

/** Negative when `a` is older than `b`, positive when newer, 0 when equal or unparseable. */
export function compareVersions(a: string, b: string): number {
  const pa = parseVersion(a)
  const pb = parseVersion(b)
  if (!pa || !pb) return 0
  for (let i = 0; i < 3; i++) if (pa[i] !== pb[i]) return pa[i] - pb[i]
  return 0
}

/** "14 dic 2026" for a yyyy-MM-dd day, with no time zone shifting it. */
export function releaseDateLabel(date: string): string {
  const [y, m, d] = date.split('-').map(Number)
  return new Intl.DateTimeFormat('es-CL', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(
    new Date(Date.UTC(y, m - 1, d)),
  )
}
