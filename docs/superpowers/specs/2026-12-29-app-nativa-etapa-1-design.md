# App 100 % nativa, etapa 1: pestañas, Hoy, registros y sincronización — diseño

**Fecha:** 2026-12-29
**Estado:** aprobado por Pau el 2026-12-29, con el cambio de abajo
**Producto:** app Android en `mobile/` (Expo). La web sigue igual para quien entra por navegador.

## Cambio al aprobarlo: sin WebView

Pau aprobó el diseño con una condición: **nada se abre en WebView**. La app solo consulta la base de datos, por detrás. Esto manda sobre cualquier parte de este documento que diga lo contrario:

- No se publica ningún APK hasta que todas las pantallas de la persona usuaria sean nativas. Las etapas pasan a ser el orden de trabajo, no publicaciones.
- Se descartan el WebView compartido, la marca `KizunaTabs/1`, el puente de rutas y las pantallas web provisorias de 1A.
- Al actualizar se leen una sola vez, sin mostrar nada, los datos que solo viven en el almacenamiento web del teléfono: apariencia, colas sin enviar y pomodoro. Es el único uso que queda del componente, y se elimina en una versión posterior.
- Las pantallas leen de Supabase con la sesión de la persona (RLS). Lo que necesita un secreto del servidor va por `/api/m/*`.
- El panel de administración sigue siendo una página web en el navegador; no forma parte de la app.
- Una prueba automática falla si alguna pantalla importa `react-native-webview`.

## Por qué

Pau quiere una app totalmente nativa que use la red por detrás, para que ande más fluida. Hoy, tras el login, casi todo es un WebView, y muchas pantallas esperan al servidor antes de mostrarse.

Este diseño reemplaza la decisión del 2026-12-15 de no revivir Hoy nativo.

## Etapas

1. **Esta:** barra de pestañas, Hoy, registros y sincronización en segundo plano.
2. Amigos, Retos y Grupos.
3. Resumen y Perfil.
4. Mapa y lo restante. Se elimina el WebView.

Cada etapa tiene su propio diseño. Lo que aún no es nativo sigue en WebView.

## Enfoques

| Enfoque | A favor | En contra |
|---|---|---|
| **Expo por etapas (elegido por Pau)** | Reusa la app publicada, `src/domain`, las RPC y el código nativo retirado en `9991946`. Deja abierta la puerta a iOS | Conviven nativo y WebView hasta la etapa 4 |
| Kotlin puro (`android-native/`) | Máximo control de Android | Reescribe la lógica, sin iOS; hoy también usa WebView |

`android-native/` queda sin uso. No se borra.

## Objetivos

1. Hoy se dibuja con lo guardado en el teléfono, sin esperar a la red.
2. Todo toque en Hoy se refleja al instante y se envía después.
3. Lo pendiente se envía aunque la app no esté en pantalla, cuando Android lo permita.
4. Nada se envía dos veces ni se pierde sin aviso.
5. No se pierde ninguna función que hoy exista en Hoy o en los registros.

**No son objetivos:** iOS, rediseñar pantallas, cambiar reglas de hábitos, hacer nativos el detalle, la creación o la edición de hábitos.

**Sería un fracaso:** un registro duplicado o perdido, una sesión cerrada por un fallo de red, o un Hoy nativo con menos funciones que el web.

## Qué hay hoy

- `HoyScreen` nativo existe, pero solo aparece sin conexión. Su cola cubre marcas, pasos, cantidades y fotos.
- `HoySync` envía y refresca con la app activa, cada 12 s. No hay tarea en segundo plano.
- Al cambiar de ruta, `app/(app)/index.tsx` vuelve a crear el WebView.
- Los paneles nativos de tiempo, lectura, entrenamiento, distancia, series, foto y pomodoro están en `9991946^`. Son anteriores a las rutinas de gimnasio y a otros cambios, así que se recuperan como base y se comparan con la web actual.
- El tema, el color y el fondo viven en las cookies y el `localStorage` del WebView. La app nativa siempre usa índigo.
- Una copia de Hoy de otro día bloquea los toques. Con Hoy nativo eso pasaría cada mañana hasta recibir datos.
- `add_time` y `add_cardio_entry` suman o insertan en cada llamada. Reintentarlas puede duplicar el registro. Las cantidades y los pomodoros ya llevan un id que lo evita.

## Diseño

### 1. Navegación

- Barra nativa con Hoy, Amigos, Retos, Resumen y Perfil. Mismos íconos, textos y orden que la web.
- Hoy queda montado al cambiar de pestaña y conserva su posición.
- **Un solo WebView** compartido por las otras cuatro pestañas, siempre montado tras su primer uso. Cambiar de pestaña navega dentro de él; no lo recrea ni repite el acceso.
- El WebView se precarga después de que Hoy se haya dibujado, nunca antes.
- La app agrega `KizunaTabs/1` al user agent. Con esa marca la web oculta su propia barra. Los APK anteriores no la envían y siguen viendo la barra web.
- Cuando la web abre `/` o una ruta de registro que ya es nativa, avisa a la app y se abre la pantalla nativa. Se acepta solo un mensaje de forma exacta y de nuestro origen, igual que el puente del botón Atrás.
- Los push y los enlaces `kizuna://app/...` pasan por el mismo mapa de rutas: nativa si existe, WebView si no.
- Botón Atrás: cierra el panel abierto, luego retrocede dentro de la pestaña, luego vuelve a Hoy y por último sale.
- Si cambia la versión de la app, se descartan las copias HTML guardadas, porque incluyen la barra web.

### 2. Hoy

Hoy nativo es la única pantalla de Hoy, con o sin red. Incluye lo que muestra la web:

- progreso, rachas, congelados, chips de grupo y pasos;
- cantidades, foto y acceso a cada registro;
- campana de notificaciones, primeros pasos, hábitos programados, mes, viaje en curso, metas, pomodoro activo y archivados;
- celebraciones, el gato y el aviso para marcar ayer hasta el mediodía;
- avisos de mantenimiento y anuncios de la administración.

Tocar el nombre de un hábito abre su detalle, y “Nuevo hábito” abre el formulario. Ambos siguen en WebView.

**Cambio de día.** Al pasar la medianoche en la zona del perfil, la copia guardada se convierte en el nuevo día: mismos hábitos, sin marcas, con rachas recalculadas por `src/domain`. Se puede marcar de inmediato. Los hábitos programados aparecen al llegar los datos del servidor.

**Primera vez.** Sin copia guardada se ve un esqueleto. Sin copia y sin red, un mensaje con “Reintentar”.

**Apariencia.** La web envía a la app el tema, el color, el fondo (incluida la foto) y sus intensidades, al cargar y al cambiarlos. La app los guarda. Hasta recibirlos por primera vez usa los valores por defecto.

### 3. Registros

Pantallas nativas para cantidad, tiempo, lectura, entrenamiento con rutinas, distancia, series, foto y pomodoro. Permiten crear, editar y borrar, igual que la web.

| Acción | Sin red |
|---|---|
| Marcar, deshacer, pasos, cantidad, foto | Se guarda y se envía |
| Tiempo, distancia, lectura, series, entrenamiento, bloques de pomodoro | Se guarda y se envía |
| Elegir libros, series, ejercicios y rutinas | De la copia guardada |
| Crear un libro, una serie, un ejercicio o una rutina | Necesita internet |
| Editar o borrar registros de días anteriores | Necesita internet |

Un entrenamiento en el gimnasio guarda la ubicación del momento en que se registró.

### 4. Cola y sincronización

- Un solo almacén en el teléfono y una sola función de envío, usada en primer y segundo plano. Nunca corren dos envíos a la vez.
- Los toques siempre se guardan primero en la cola, también con conexión.
- Las operaciones de un mismo hábito se envían en el orden en que se hicieron. Un fallo de red detiene el envío y conserva la cola.
- La cola nativa de la versión anterior se conserva al actualizar. Las colas del WebView (marcas, pasos, cantidades y fotos pendientes) se importan una vez. Con `KizunaTabs/1`, la web deja de enviar por su cuenta y pasa esas acciones a la app.
- **Sin duplicados:** una migración agrega versiones de `add_time` y `add_cardio_entry` que reciben un id de registro y el día del toque. Repetir el mismo id no suma nada. Las funciones actuales se mantienen para la web y los APK anteriores.
- **Días:** se mantiene la regla de `checkin-window`: ayer se acepta hasta el mediodía. Las cantidades, los pasos, las fotos y los pomodoros conservan su regla actual del mismo día.
- **Rechazos:** si el servidor rechaza algo o venció su plazo, Hoy vuelve al estado real y muestra qué hábito no se guardó y por qué. Hoy esos casos se descartan en silencio.
- **Registros con detalle rechazados:** el contenido no se borra. Queda como “No se guardó”, con opciones para corregirlo o descartarlo. Un entrenamiento rechazado por la ubicación se puede guardar como “Casa”. La cola reserva este estado desde 1A.

**Cuándo sincroniza**

| Momento | Qué hace |
|---|---|
| Tras un toque con red | Envía en seguida |
| Al abrir la app, volver a ella o recuperar la red | Envía y refresca |
| Hoy visible | Refresca cada 60 s (antes 12 s) y al deslizar hacia abajo |
| App en segundo plano o cerrada | `expo-background-task`, intervalo mínimo de 15 min: envía y refresca |

Android decide el momento exacto. Si la persona fuerza la detención de la app, no hay sincronización hasta que la abra. Algunos fabricantes lo limitan más.

En segundo plano, un fallo de red al renovar la sesión no la cierra.

**Al salir de la sesión**

- **Cierre voluntario:** el botón de Perfil web avisa a la app antes de cerrar. Si hay cambios sin enviar, la app intenta enviarlos; si no puede, ofrece “Cancelar” o “Salir y descartar”. Después cancela la tarea y borra la cola y las copias.
- **Cierre involuntario** (por ejemplo, al salir desde otro teléfono): la cola se conserva para esa misma cuenta y se envía cuando vuelva a entrar, con las reglas de días de siempre. Otra cuenta en el mismo teléfono no la ve ni la envía.

**Mantenimiento.** Con red, bloquea la app igual que la web y pausa los envíos; la cola se conserva. Sin red, Hoy sigue disponible. Un endpoint indica si la cuenta es administradora, para mantener su excepción y su barra de acceso al panel.

## Entrega

Requiere un APK nuevo, porque agrega un módulo nativo. No basta con una actualización OTA. Se hace en dos partes dentro de la misma etapa:

- **1A:** pestañas, WebView único, Hoy completo, apariencia, cola y segundo plano. Los registros con panel se abren todavía en WebView y necesitan internet; si la marca del hábito está en cola, se envía antes de abrirlos. El pomodoro sigue en el WebView: este avisa a la app su estado para mostrarlo en Hoy, y envía sus bloques pendientes desde cualquier página, no solo desde Hoy web.
- **1B:** registros nativos y pomodoro. Al actualizar, la app importa una vez el pomodoro en curso y los bloques sin enviar del WebView.

Orden de cada publicación: Pau aplica la migración, se despliega la web, y después se publica el APK. La migración corresponde a 1B. Cada parte lleva su entrada en `src/lib/releases.ts`. Nada se publica sin confirmación de Pau.

## Cómo se comprueba

1. Medir en un APK de release, antes y después, el tiempo desde tocar el ícono hasta ver Hoy y desde tocar una pestaña hasta ver contenido. La mejora se informa con esas cifras.
2. Hoy se dibuja con copia guardada sin hacer ninguna petición antes.
3. En modo avión: cada acción de la tabla que se guarda queda visible al reiniciar la app. Al volver la red hay exactamente un registro por acción.
4. Cortar la red después de que el servidor recibe una petición y antes de la respuesta no duplica tiempo ni distancia.
5. Con la app fuera de pantalla y cambios pendientes, `adb shell cmd jobscheduler run -f` los envía.
6. Marcar a las 23:59 y a las 00:01 sin red deja cada marca en su día.
7. Un APK anterior sigue mostrando la barra web y funcionando.
8. Las 359 pruebas actuales de `mobile/` siguen pasando, salvo las que describan el comportamiento reemplazado. `tsc` parte con 6 errores previos y debe terminar en 0.

Las pruebas SQL no se pueden correr en este equipo. La migración se entrega con su prueba pgTAP, y se dirá si quedó sin ejecutar.

## Decisiones mías, para revisar

- Dos partes (1A y 1B), para probar antes la base.
- Un WebView compartido, en vez de uno por pestaña, por memoria.
- Crear libros, series, ejercicios y rutinas queda con internet.
- Refresco cada 60 s en vez de 12 s, por batería y consumo.
- El detalle y el formulario de hábitos siguen en WebView en esta etapa.
- En 1A los registros con panel necesitan internet; sin red llegan en 1B.
- Si la sesión se cierra sola, los cambios pendientes esperan a que vuelva la misma cuenta.
- Un entrenamiento rechazado se puede corregir en vez de perderse.
- El mantenimiento también bloquea Hoy nativo cuando hay red.

## Queda a criterio de quien lo construya

Componentes, estructura de archivos, formato de los mensajes del puente, forma de los tipos de la cola y nombres de las funciones SQL.
