/**
 * Mirror of web `src/lib/sw-cache.ts` (`SHELL_PATHS`, `SHELL_PATH_PATTERNS`, `isShellPathname`).
 * Kept here so mobile does not import the SW module (outside shared-whitelist). Keep in sync when
 * the web shell allowlist grows.
 */
export const SHELL_PATHS = [
  "/",
  "/amigos",
  "/amigos/explorar",
  "/retos",
  "/retos/nuevo",
  "/retos/practica",
  "/resumen",
  "/resumen/peso",
  "/resumen/lectura",
  "/resumen/tiempo",
  "/resumen/series",
  "/resumen/distancia",
  "/resumen/gimnasio",
  "/perfil",
  "/perfil/ajustes",
  "/perfil/ajustes/novedades",
  "/perfil/comentarios",
  "/habitos/nuevo",
  "/habitos/archivados",
  "/habitos/rutinas",
  "/notificaciones",
  "/metas",
  "/mapa",
  "/deudas",
  "/libros",
  "/series",
  "/grupos",
  "/grupos/nuevo",
  "/listo",
  "/legal/terminos",
  "/legal/privacidad",
] as const;

export const SHELL_PATH_PATTERNS: readonly RegExp[] = [
  /^\/habitos\/[^/]+$/,
  /^\/habitos\/[^/]+\/(editar|entrenamiento|pomodoro|visto|tiempo|lectura|foto|distancia)$/,
  /^\/retos\/[^/]+$/,
  /^\/grupos\/[^/]+$/,
  /^\/mapa\/viajes\/[^/]+$/,
  /^\/resumen\/ejercicio\/[^/]+$/,
  /^\/resumen\/cantidad\/[^/]+$/,
  /^\/resumen\/gimnasio\/[^/]+$/,
  /^\/@[^/]+$/,
  /^\/u\/[^/]+$/,
];

/** True when pathname is an exact shell path or a known dynamic shell pattern. */
export function isShellPathname(pathname: string): boolean {
  if ((SHELL_PATHS as readonly string[]).includes(pathname)) return true;
  return SHELL_PATH_PATTERNS.some((re) => re.test(pathname));
}
