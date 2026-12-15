# Offline app cycle 1 — Implementation Plan

> **For agentic workers:** Use kizuna-bugs / kizuna-mejoras / kizuna-features per task. Spec: `docs/superpowers/specs/2026-12-15-offline-app-design.md`.

**Goal:** Sin red, navegar las 5 pestañas (copia stale), marcar hábitos simples + cantidad con cola durable, y decir claro qué necesita internet — sin overlay nativo que mate toda la app.

**Architecture:** Ampliar SW shell cache; hard nav offline en BottomNav; soft-fail en WebView; unificar quantity en localStorage; UX “necesita internet”.

**Tech Stack:** Next.js App Router, Serwist SW, localStorage outbox, React Native WebView.

## Global Constraints

- Copy en español neutro, tú.
- No inventar sync de feed/mapa/foto/retos en este ciclo.
- Logout sigue limpiando caches runtime + colas.
- Cargas offline nativas sin `X-Kizuna-Native`.
- Tests: vitest (web) + jest (mobile).

---

### Task 1: SW shell — 5 pestañas

**Files:**
- Modify: `src/lib/sw-cache.ts`
- Modify: `src/app/sw.ts`
- Modify: `tests/unit/sw-cache.test.ts`

**Produces:** `isOfflineShell`, `SHELL_CACHE_NAME`, `SHELL_PATHS`, `isCacheableShell`; `isOfflineHome` puede delegar o quedar deprecado en favor de shell.

- [ ] Extender matchers: navigate a `/`, `/amigos`, `/retos`, `/resumen`, `/perfil` (pathname exacto, search vacío).
- [ ] Cache `kizuna-shell`, NetworkFirst, timeout 4s, maxEntries ≥ 5, solo HTML 200 no redirect.
- [ ] Mantener CLEAR_CACHES (borra runtime; shell incluido si no es precache).
- [ ] Tests de matcher + isCacheable.
- [ ] Commit: `feat(sw): cache bottom-nav shell pages for offline`

---

### Task 2: Hard nav offline en BottomNav

**Files:**
- Modify: `src/components/BottomNav.tsx`
- Create or modify: `tests/unit/bottom-nav*.test.ts` (si no hay, test del helper)

**Produces:** al estar offline, tap de tab hace `location.assign(href)` (document navigate) en vez de soft Link RSC.

- [ ] Helper `shouldHardNavigateOffline(online: boolean): boolean` o onClick que `preventDefault` + assign cuando `!navigator.onLine`.
- [ ] Online: Link igual que hoy (prefetch).
- [ ] Test del helper / comportamiento.
- [ ] Commit: `fix(nav): hard-navigate tabs when offline so SW shell cache hits`

---

### Task 3: Nativa — soft-fail overlay

**Files:**
- Modify: `mobile/src/web/WebScreenView.tsx`
- Modify: `mobile/src/web/WebScreenView.test.tsx`

**Produces:** si `loaded.current` y falla una nav posterior, no overlay fatal a pantalla completa; `goBack()` o dismiss; solo overlay fatal si nunca cargó.

- [ ] En `onError`: si ya hubo load OK → `webRef.goBack()` y/o no `setLoadFailed(true)`.
- [ ] Tests: load fail antes de load → Sin conexión; fail después → no overlay (o goBack).
- [ ] Commit: `fix(mobile): do not kill WebView shell on later offline navigations`

---

### Task 4: Quantity queue durable (localStorage)

**Files:**
- Modify: `src/lib/quantity-queue.ts`
- Modify tests de quantity si existen
- Check: `OfflineSync` / QuantityControl siguen flusheando

**Produces:** misma API; persistencia en `localStorage` (no sessionStorage); migrar/leer sessionStorage una vez si hay datos viejos.

- [ ] Cambiar store a localStorage; opcional read-once migrate from sessionStorage.
- [ ] Tests de persistencia.
- [ ] Commit: `fix(offline): keep quantity taps in localStorage across WebView kills`

---

### Task 5: UX necesita internet + banner

**Files:**
- Modify: `src/components/OfflineBanner.tsx`
- Modify: puntos de acción que fallan offline sin cola (HabitRow foto/pasos, ReactionBar, etc. — solo los más visibles del shell; YAGNI: helper `needsNetworkToast` / sheet corto)
- Create: `src/lib/offline-copy.ts` (mensajes)

**Produces:** banner actualizado; al menos 1–2 acciones no-encolables muestran “Esto necesita internet”.

- [ ] Copy banner: hábitos simples y sumas se guardan; otras pantallas muestran lo último / acciones necesitan red.
- [ ] Helper + uso en 1 flujo típico no encolable (p. ej. reacción o abrir cámara).
- [ ] Commit: `feat(offline): honest needs-network copy and banner`

---

### Task 6: Releases + verify

**Files:**
- Modify: `src/lib/releases.ts` (nota interna ciclo)
- Run: vitest sw-cache, offline-queue, quantity; jest WebScreenView

- [ ] Nota releases.
- [ ] Tests verdes.
- [ ] Commit si hace falta: `chore: note offline shell cycle 1 in releases`

---

## Spec coverage

| Spec | Task |
|------|------|
| SW 5 tabs | 1 |
| Hard nav | 2 |
| Soft-fail nativo | 3 |
| Cola cantidad durable | 4 |
| UX necesita red + banner | 5 |
| Logout CLEAR_CACHES | 1 (sin cambio; ya) |
| Check-ins simples | ya existe; no romper |

## Out of scope (do not implement)

Data snapshot tipado, encolar foto/pasos/social, TanStack nativo, mapa offline.
