# App 100 % nativa — plan

> **For agentic workers:** use superpowers:executing-plans. Steps use checkbox syntax.

**Goal:** que la app Android no abra ninguna pantalla en WebView y sincronice con Supabase por detrás.

**Architecture:** Hoy y los registros usan una cola propia en MMKV (`mobile/src/hoy`). Las demás pantallas leen con TanStack Query, guardado en MMKV: muestran lo último y se actualizan por detrás. Un solo motor de sincronización sirve en primer y segundo plano.

**Tech Stack:** Expo 58, expo-router, TanStack Query 5, MMKV, supabase-js, expo-background-task.

**Spec:** `docs/superpowers/specs/2026-12-29-app-nativa-etapa-1-design.md`

## Global Constraints

- Ninguna pantalla importa `react-native-webview`.
- Lógica compartida desde `src/domain` y `src/lib` según `mobile/shared-whitelist.json`; sin imports de Next ni de servidor.
- Textos en español, iguales a los de la web.
- Segundo plano: intervalo mínimo de 15 min. Hoy visible: refresco cada 60 s.
- No se publica, ni se hace push, ni se aplica una migración sin confirmación de Pau.

## Review Focus

- Abrir la app un día nuevo sin red: los hábitos aparecen sin marcas y se pueden tocar.
- Cambia el día con cambios en cola: cada marca queda en su día o se avisa.
- Tarea en segundo plano sin sesión o con otra cuenta: no envía nada.
- La red se corta tras llegar la petición: no se duplica.
- El servidor rechaza un cambio: se muestra qué hábito y por qué.

## Bloque A — Motor

### Task 1: Cambio de día
**Files:** Create `mobile/src/hoy/rollover.ts`, `rollover.test.ts`.
**Produces:** `rollover(snapshot: HoySnapshot, now: Date): HoySnapshot`
- [ ] Prueba: mismo día devuelve el mismo objeto; día siguiente conserva hábitos, pasos e historial y vacía `itemChecks`, `todayCheckins`, `logs`, `quantity`; un reloj atrasado no retrocede; las marcas en cola de ayer cuentan en el historial.
- [ ] Implementar y pasar.

### Task 2: Avisos de rechazo y orden de envío
**Files:** Modify `mobile/src/hoy/{types,store,flush}.ts` y sus pruebas.
**Produces:** `Refusal = { id: string; habitId: string; reason: string; at: string }`, `readRefusals(userId)`, `addRefusal(userId, r)`, `dismissRefusal(userId, id)`
- [ ] Prueba: un rechazo final y un vencimiento guardan un aviso; un fallo de red no; otra cuenta no los lee.
- [ ] Prueba: dentro de un hábito se respeta el orden de la cola.
- [ ] Implementar y pasar.

### Task 3: Un solo motor y segundo plano
**Files:** Create `mobile/src/hoy/engine.ts`, `mobile/src/background/task.ts` y pruebas. Modify `mobile/src/hoy/sync.tsx`, `mobile/app/_layout.tsx`, `mobile/src/auth/use-logout.ts`, `mobile/app.config.ts`.
**Produces:** `syncHoy(userId): Promise<"done" | "pending" | "failed">`; `registerBackgroundSync()`, `unregisterBackgroundSync()`
- [ ] Prueba: dos llamadas simultáneas comparten un envío; sin sesión no envía; un error de red devuelve fallo y conserva la cola; cerrar sesión cancela la tarea.
- [ ] Implementar y pasar.

### Task 4: Caché para las demás pantallas
**Files:** Create `mobile/src/data/{query-client,connectivity,use-saved}.ts(x)`; modify `persist.ts`, `wiring.ts`.
**Produces:** `useSaved<T>(key: string, load: (c: Client, userId: string) => Promise<T>)` → `{ data, savedAt, refreshing, failed, refresh }`
- [ ] Prueba: muestra lo guardado antes de terminar la red; un fallo conserva lo guardado; la clave incluye la cuenta; cerrar sesión lo borra.
- [ ] Implementar y pasar.

## Bloque B — Hoy y registros
- [ ] **5.** Pestañas nativas, Hoy siempre nativo, mapa de rutas de push y enlaces.
- [ ] **6.** Hoy completo: chips, campana, primeros pasos, programados, mes, viaje, pomodoro, archivados, celebraciones, avisos, mantenimiento.
- [ ] **7.** Migración idempotente de tiempo y distancia, con su prueba pgTAP.
- [ ] **8.** Registros: tiempo, lectura, distancia, series, entrenamiento y rutinas, foto, pomodoro (base: `9991946^`).
- [ ] **9.** Hábitos: detalle, nuevo, editar, archivados, rutinas.
- [ ] **10.** Apariencia: tema, color, fondo e importación de datos del almacenamiento web.

## Bloque C — Amigos, Retos y Grupos
- [ ] **11.** Amigos, explorar, perfil público, solicitudes, reacciones y comentarios.
- [ ] **12.** Retos: lista, detalle, nuevo, editar, práctica, deudas.
- [ ] **13.** Grupos: lista, explorar, detalle, vista, nuevo, invitaciones, votos de fotos.

## Bloque D — Resumen y Perfil
- [ ] **14.** Resumen y sus detalles, metas, series, libros.
- [ ] **15.** Perfil, ajustes, novedades, comentarios, notificaciones.
- [ ] **16.** Bienvenida, registro, recuperar contraseña, legal, eliminar cuenta.

## Bloque E — Mapa y cierre
- [ ] **17.** Mapa, salidas y viajes, con mapa nativo.
- [ ] **18.** Quitar el WebView, agregar la prueba que lo prohíbe, medir en release, novedades y APK.

Cada bloque de B a E detalla sus tareas con firmas y pruebas al comenzar, con el código real delante.
