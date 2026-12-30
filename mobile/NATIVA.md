# Pantallas nativas: guía

La app no abre nada en un WebView. Cada pantalla de la web tiene su archivo en `app/` con **la misma ruta** (`/habitos/[id]/editar` → `app/(app)/habitos/[id]/editar.tsx`), que solo exporta el componente de `src/<área>/`.

## Datos
- **Leer**: directo a la base, con `useSaved(key, load)` (`src/data/use-saved.ts`). Muestra la última copia al instante y lee detrás. `load(client, userId)` devuelve JSON puro: sin `Map`, `Set`, `Date` ni `undefined` dentro de arreglos (convierte un `Map` con `Object.fromEntries`). Un error de lectura **se lanza**, nunca se vuelve "vacío" (`read`, `readRows` de `@/lib/read`).
- Los cargadores de `../src/lib/*-data.ts` corren tal cual en el teléfono (Metro cambia `@/lib/supabase/server` por el cliente del teléfono). Reúsalos. Lo compartido está en `shared-whitelist.json`; si agregas un archivo, `pnpm vitest run tests/unit/shared-whitelist.test.ts` desde la raíz tiene que pasar. Lógica pura que está dentro de un componente de la web: sácala a un `.ts` junto a él (la web la importa de ahí) y compártela, no la copies.
- `useViewer()` (`src/data/viewer.ts`): perfil propio (zona horaria, usuario, avatar).
- **Escribir**: `const save = useAction(); save.run(() => actions.habitos.archiveHabit(id), { success, toast })` (`src/api/`). `actions.<grupo>.<función>` son las server actions de la web, con sus tipos; los grupos están en `../src/app/api/m/action/registry.ts`. `save.pending` y `save.error` van al botón y a `<FieldNote error>`. Al terminar se releen las pantallas guardadas. Una foto: `file({ uri, name, type })`. No llames `rpc`/`insert`/`update` desde una pantalla.
- El botón de una acción se bloquea con `pending`; sin red el mensaje sale solo.

## UI
- Todo desde `src/ui`: `Screen`, `Txt`, `Button`, `IconButton`, `TextButton`, `Card`, `ListCard`, `ListRow`, `ListSection`, `SectionHeader`, `Input`, `PickerField`, `FieldNote`, `Chip`, `ChipRow`, `Segmented`, `Toggle`, `Checkbox`, `CheckBox`, `Sheet`, `ConfirmSheet`, `useToast`, `Avatar`, `usePhotoZoom`, `ProgressRing`, `ProgressBar`, `EmptyState`. Colores con `useTheme()`; color de hábito con `theme.habitColor(key)`. Nunca `fontWeight` (usa `v` de `Txt`). Íconos: `PhosphorIcon name="caret-right"` (nombre Phosphor en kebab-case; si falta uno, agrégalo a `EXTRA` en `scripts/gen-phosphor.mjs` y corre el script).
- `Screen saved={x}` pinta el cargando, el "Reintentar" y "Sin conexión"; los hijos se evalúan igual antes de que haya datos, así que el contenido va en un componente aparte: `{x.data ? <Contenido data={x.data} /> : null}`.
- Navegar: `const open = useOpen(); open("/retos/123")`. Volver: `back` en `Screen`, o `useBack()`.
- Listas largas (más de unas 30 filas): `Screen fixed` + `FlatList`.
- Mismos textos, orden y reglas que la web. Sin em dashes. Objetivo táctil de 44 px, `accessibilityLabel` en lo que no tenga texto. Nada de `hover`.
- Los `searchParams` de la web (pestañas, mes) son estado local, inicial desde `useLocalSearchParams`.

## Pruebas
- `npx jest src/<área>` y `npx tsc --noEmit`. Cada cargador lleva una prueba `*.live.test.ts` con `liveIt` y `liveClient()` (`src/testing/live.ts`), que se corre con `LIVE=1 npx jest src/<área>` contra la base **local**, y comprueba que el resultado sobrevive `JSON.parse(JSON.stringify(x))`.

## Enlaces y sesión

- `plugins/with-latest-intent.js`: un enlace que llega con la app sacada de memoria se conserva; sin esto abre Hoy.
- `plugins/with-single-link-activity.js`: evita que Android pregunte con qué Kizuna abrir.
- `callAction` renueva la sesión y reintenta una vez si el servidor ya no la reconoce; si no se puede, lleva al inicio.

## Escrituras sin conexión

- **Hoy y registros**: una sola cola (`src/hoy/outbox.ts`), en el orden en que se hicieron. Un registro es `kind: "log"` con su día; `send-log.ts` busca el check-in de ese día y guarda encima. Los formularios usan `useLogSave(target)` (`src/logs/use-log-save.ts`): con red responde como siempre, sin red queda en el teléfono y se ve al tiro.
- Las sumas (`time-add`, `cardio-add`) guardan lo que tenía el servidor antes del primer intento: si se pierde la respuesta, el reintento sabe que ya llegó.
- **Ajustes y Cuerpo**: `useSetting()` (`src/offline/`). Solo espera el último valor de cada cosa. `useSaved` pinta lo pendiente encima de cada lectura.
- `src/offline/copies.ts` deja en el teléfono las listas y los ajustes aunque nunca se hayan abierto.
- Todo lo demás usa `useAction` y necesita red.
