# Offline de verdad — diseño

**Fecha:** 2026-12-15  
**Estado:** pendiente de revisión  
**Producto:** Kizuna (web + APK WebView)  
**Decisión de Pau:** opción 3 — casi toda la app usable sin internet; lo que necesite red lo dice claro. Enfoque por capas (shell → datos → cola), empezando por el ciclo 1.

---

## Problema

Con la APK 1.1.5, sin red **abre Hoy** (snapshot del service worker). Al tocar otra pestaña (Amigos, Retos, Resumen, Perfil) o al hacer casi cualquier otra cosa, falla la red y la nativa muestra **«Sin conexión»** a pantalla completa. Parece que “toda la app murió”.

Hoy el offline es **deliberadamente mínimo**: una sola página HTML autenticada (`/`) + cola de check-ins booleanos simples. Eso ya no alcanza la expectativa de producto.

---

## Meta de producto

Sin internet, la persona puede:

1. **Abrir y navegar** las secciones principales sin pantalla negra fatal.
2. **Actuar** donde sea seguro (Hoy: marcas y sumas) con cola local y sync al volver.
3. **Entender** qué necesita red (mensaje claro, no error genérico).

No prometemos sync social, mapa, fotos firmadas ni retos en vivo offline en el ciclo 1.

---

## Arquitectura actual (punto de partida)

| Capa | Qué hay hoy | Path clave |
|------|-------------|------------|
| Shell | Precache estáticos + brand; **solo** navigate `/` en `kizuna-home` | `src/app/sw.ts`, `src/lib/sw-cache.ts` |
| Datos | Ningún snapshot tipado; HTML de Hoy como fallback | — |
| Cola | Check-ins `check`/`undo` en `localStorage`; cantidad en `sessionStorage` (otra cola) | `offline-queue.ts`, `quantity-queue.ts` |
| Nativa | Una WebView; offline start carga `/` si `wasWebLinked`; overlay fatal en `onError` | `mobile/src/web/WebScreen*.tsx` |

`docs/NATIVE_APP.md` (Hoy nativo + TanStack) está **desactualizado**. La app autenticada es WebView; invertir en web SW + colas, no revivir Hoy nativo en este diseño.

---

## Enfoque elegido: tres capas, tres ciclos

```
┌─────────────────────────────────────────┐
│ 1. Shell cache                          │
│    Precache + static + brand (ya)       │
│    + HTML de las 5 pestañas visitadas   │
│    + soft-fail nativo (no matar shell)  │
├─────────────────────────────────────────┤
│ 2. Data cache (ciclo 2+)                │
│    Snapshot tipado Hoy (+ tabs)         │
│    Banner “datos de …” / sin actualizar │
├─────────────────────────────────────────┤
│ 3. Mutation queue                       │
│    Outbox unificado (localStorage/IDB)  │
│    Ciclo 1: check/undo + cantidad       │
│    Ciclo 2+: pasos / más ops Hoy        │
└─────────────────────────────────────────┘
```

**Ciclo 1 (este spec):** capas 1 + cola unificada parcial + UX “necesita red”.  
**Ciclo 2:** data cache tipado + más mutaciones Hoy.  
**Ciclo 3:** ampliar solo donde aporte (sin fingir feed/mapa).

---

## Ciclo 1 — alcance

### Incluye

1. **Service worker — shell de pestañas**  
   Cachear document navigations de las rutas del BottomNav:
   - `/`, `/amigos`, `/retos`, `/resumen`, `/perfil`  
   Estrategia: `NetworkFirst` (timeout corto), cache dedicado (p. ej. `kizuna-shell`), varias entradas (no solo 1), solo HTML 200 no redirect. Borrar en logout (`CLEAR_CACHES`, ya existe).  
   Soft navigation (RSC): offline debe usar **hard navigation** a la ruta (o equivalente) para pegarle al matcher `mode === 'navigate'`. Sin eso, el cache HTML no sirve.

2. **Nativa — no matar el shell**  
   Si el WebView ya cargó OK y una navegación posterior falla por red: no overlay a pantalla completa que tape todo; volver atrás o mostrar error inline / sheet. Hoy (u otra pestaña ya en cache) sigue usable.

3. **Cola unificada (parcial)**  
   - Mover quantity de `sessionStorage` → mismo outbox durable (`localStorage` o un módulo outbox compartido).  
   - Seguir soportando check/undo de hábitos simples.  
   - Flush al volver online (patrón `OfflineSync`).

4. **UX “necesita internet”**  
   Para acciones que el ciclo 1 **no** encola (foto, pasos, reacciones, retos, mapa, CRUD hábitos, etc.): al tocar offline, mensaje corto en tú (sheet/toast), sin pantalla negra.  
   Banner offline actualizado: qué se guarda y qué no.

5. **Copy / releases**  
   Notas internas + copy de banner alineados con el comportamiento real.

### No incluye (explícito)

- IndexedDB / Dexie como store principal (ciclo 2 si hace falta).
- Snapshot JSON tipado de hábitos/feed.
- Encolar foto, pasos, reacciones, retos, mapa, gym.
- Revivir pantallas Hoy nativas / TanStack en mobile.
- Offline sin haber abierto cada pestaña **al menos una vez online** (el shell cache es “última visita”).

---

## Comportamiento por área (ciclo 1)

| Área | Sin red | Notas |
|------|---------|--------|
| Abrir app (sesión previa en el teléfono) | Abre shell (Hoy u última ruta cacheada) | Igual que 1.1.5 + más rutas |
| BottomNav (5 tabs) | Abre última copia HTML si se visitó online | Solo lectura stale para Amigos/Retos/… |
| Hoy — marcar/desmarcar simple | Sí → cola → sync | Ya existe; se mantiene |
| Hoy — sumar cantidad | Sí → cola durable | Unificar con outbox |
| Hoy — foto / pasos / sheets | Mensaje “necesita internet” | No encolar aún |
| Amigos / Retos — mirar | Snapshot HTML si visitado | Acciones → necesita red |
| Resumen / Perfil — mirar | Igual | Mutaciones → necesita red |
| Mapa / gym / CRUD | Mensaje claro | Siempre red en ciclo 1 |
| Login / handoff | Necesita red | Sin cambio |

---

## Criterios de aceptación (ciclo 1)

1. Tras visitar las 5 pestañas **con red**, modo avión: cada tab abre (copia stale), no overlay nativo que mate toda la app.
2. En Hoy offline: marcar hábito simple y sumar cantidad; al volver online, se envían; banner refleja cola.
3. Tocar una acción no soportada offline → mensaje claro; la app no queda en “Sin conexión” fatal.
4. Logout sigue borrando caches de shell/runtime y la cola.
5. Tests unitarios de matchers SW + outbox; smoke manual en APK o WebView.

---

## Riesgos y mitigaciones

| Riesgo | Mitigación |
|--------|------------|
| Soft nav RSC no usa cache HTML | Hard nav offline en BottomNav (o `location.assign`) cuando `navigator.onLine === false` |
| HTML autenticado en disco (PII) | Solo en dispositivo del usuario; `CLEAR_CACHES` en logout; no ampliar a rutas ajenas |
| Datos stale confunden | Banner “Sin conexión — mostrando lo último que viste”; no fingir live |
| Quantity se perdía al matar WebView | Pasar a storage durable en el outbox unificado |
| Header nativo salta SW | Mantener: cargas offline/directas **sin** `X-Kizuna-Native` |

---

## Fuera de este ciclo (recordatorio)

Comentarios en fotos, login Google, sync de fondito a cuenta — tickets aparte, no mezclar.

---

## Próximo paso tras aprobación del spec

Plan de implementación en `docs/superpowers/plans/2026-12-15-offline-app.md` (writing-plans), luego ciclo Kizuna (bugs / mejoras / features según tickets del plan).
