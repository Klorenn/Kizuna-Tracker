import { safePathShape } from "@/lib/safe-internal-path";

export const TAB_ROUTES = [
  { name: "index", href: "/", title: "Hoy", icon: "house" },
  { name: "amigos", href: "/amigos", title: "Amigos", icon: "users" },
  { name: "retos", href: "/retos", title: "Retos", icon: "trophy" },
  { name: "resumen", href: "/resumen", title: "Resumen", icon: "chart-bar" },
  { name: "perfil", href: "/perfil", title: "Perfil", icon: "user" },
] as const;

const ID = "[^/]+";
/** Every screen of the app keeps the web's own path, so a push, a shared link and a row all speak the same language. */
const SCREENS: readonly RegExp[] = [
  "/", "/premium", "/listo", "/notificaciones", "/series", "/libros", "/metas", "/deudas",
  "/habitos/(nuevo|rutinas|archivados)", `/habitos/${ID}`, `/habitos/${ID}/(editar|foto|distancia|lectura|entrenamiento|pomodoro|tiempo|visto)`,
  "/amigos", "/amigos/explorar", `/u/${ID}`, `/invite/${ID}`, `/g/${ID}`,
  "/retos", "/retos/(nuevo|practica)", `/retos/${ID}`, `/retos/${ID}/editar`,
  "/grupos", "/grupos/(nuevo|explorar)", `/grupos/${ID}`, `/grupos/${ID}/vista`,
  "/resumen", "/resumen/(series|gimnasio|peso|distancia|lectura|tiempo)", `/resumen/(cantidad|ejercicio|gimnasio)/${ID}`,
  "/perfil", "/perfil/(ajustes|comentarios)", "/perfil/ajustes/novedades",
  "/mapa", `/mapa/viajes/${ID}`,
  "/bienvenida", "/login", "/registro", "/recuperar", "/recuperar/(nueva|confirmar)", "/legal/(terminos|privacidad)", "/eliminar-cuenta",
].map((p) => new RegExp(`^${p}$`));

/**
 * The app route for a web path (a push, a link, a row). Null when it is not a safe internal path or no screen of the app
 * shows it (the admin panel lives in the browser): do not navigate.
 */
export function routeFor(url: unknown): string | null {
  const path = safePathShape(url);
  if (!path) return null;
  const pathname = path.split(/[?#]/)[0].replace(/^\/@/, "/u/").replace(/(.)\/$/, "$1");
  if (!SCREENS.some((re) => re.test(pathname))) return null;
  return pathname + path.slice(path.split(/[?#]/)[0].length);
}
