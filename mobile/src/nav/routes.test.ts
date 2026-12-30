import { existsSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { routeFor } from "./routes";

const APP = join(__dirname, "../../app");
/** Every route of the app folder as a path, groups removed: "/habitos/[id]/editar". */
function screens(dir = APP, path = ""): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) return screens(p, /^\(.*\)$/.test(n) ? path : `${path}/${n}`);
    if (!/\.tsx$/.test(n) || /^[_+]/.test(n)) return [];
    const name = n.replace(/\.tsx$/, "");
    return [name === "index" ? path || "/" : `${path}/${name}`];
  });
}

describe("routeFor", () => {
  it("every screen keeps the web's own path and query", () => {
    for (const p of ["/", "/amigos?tab=solicitudes", "/habitos/3f2a", "/habitos/3f2a/editar", "/retos/9", "/grupos/nuevo", "/resumen/ejercicio/7", "/premium"]) expect(routeFor(p)).toBe(p);
  });
  it("accepts the web's other spellings", () => {
    expect(routeFor("/@ana")).toBe("/u/ana");
    expect(routeFor("/retos/")).toBe("/retos");
  });
  it("is null for the admin panel, unknown paths and anything that is not a relative path of ours", () => {
    for (const bad of ["/admin", "/nope", "/habitos/3f2a/nope", "https://evil.com", "//evil.com", "/a/../b", "javascript:alert(1)", "", null, undefined, 7]) expect(routeFor(bad)).toBeNull();
  });
  it("every file in app/ is reachable, and every path it accepts has a file", () => {
    const files = screens();
    for (const f of files) expect([f, routeFor(f.replace(/\[[^\]]+\]/g, "x1"))]).toEqual([f, f.replace(/\[[^\]]+\]/g, "x1")]);
    const wanted = [
      "/", "/premium", "/listo", "/notificaciones", "/series", "/libros", "/metas", "/deudas", "/habitos/nuevo", "/habitos/rutinas", "/habitos/archivados",
      "/habitos/[id]", ...["editar", "foto", "distancia", "lectura", "entrenamiento", "pomodoro", "tiempo", "visto"].map((s) => `/habitos/[id]/${s}`),
      "/amigos", "/amigos/explorar", "/u/[username]", "/invite/[code]", "/g/[code]", "/retos", "/retos/nuevo", "/retos/practica", "/retos/[id]", "/retos/[id]/editar",
      "/grupos", "/grupos/nuevo", "/grupos/explorar", "/grupos/[id]", "/grupos/[id]/vista", "/resumen", ...["series", "gimnasio", "peso", "distancia", "lectura", "tiempo"].map((s) => `/resumen/${s}`),
      "/resumen/cantidad/[habitId]", "/resumen/ejercicio/[id]", "/resumen/gimnasio/[grupo]", "/perfil", "/perfil/ajustes", "/perfil/ajustes/novedades", "/perfil/comentarios", "/mapa", "/mapa/viajes/[id]",
      "/bienvenida", "/login", "/registro", "/recuperar", "/recuperar/nueva", "/recuperar/confirmar", "/legal/terminos", "/legal/privacidad", "/eliminar-cuenta",
    ];
    expect(wanted.filter((w) => !files.includes(w))).toEqual([]);
  });
});

it("no WebView is left in the app", () => {
  const pkg = require("../../package.json") as { dependencies: Record<string, string> };
  expect(Object.keys(pkg.dependencies).filter((d) => /webview/i.test(d))).toEqual([]);
  expect(existsSync(join(__dirname, "../web"))).toBe(false);
});
