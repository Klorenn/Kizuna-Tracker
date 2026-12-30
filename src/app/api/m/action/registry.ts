import * as habitoFoto from "@/app/(app)/habitos/[id]/foto/actions";
import * as amigos from "@/app/(app)/amigos/actions";
import * as social from "@/app/(app)/amigos/social-actions";
import * as deudas from "@/app/(app)/deudas/actions";
import * as grupos from "@/app/(app)/grupos/actions";
import * as multas from "@/app/(app)/grupos/fines-actions";
import * as habitos from "@/app/(app)/habitos/actions";
import * as mapa from "@/app/(app)/mapa/actions";
import * as metas from "@/app/(app)/metas/actions";
import * as notificaciones from "@/app/(app)/notificaciones/actions";
import * as perfil from "@/app/(app)/perfil/actions";
import * as avatar from "@/app/(app)/perfil/avatar-actions";
import * as cuerpo from "@/app/(app)/perfil/body-actions";
import * as comentarios from "@/app/(app)/perfil/comentarios/actions";
import * as registros from "@/app/(app)/registros/actions";
import * as cardio from "@/app/(app)/registros/cardio-actions";
import * as cantidad from "@/app/(app)/registros/quantity-actions";
import * as rutinas from "@/app/(app)/registros/routine-actions";
import * as tiempo from "@/app/(app)/registros/time-actions";
import * as visto from "@/app/(app)/registros/watch-actions";
import * as entrenamiento from "@/app/(app)/registros/workout-actions";
import * as retos from "@/app/(app)/retos/actions";
import * as practica from "@/app/(app)/retos/practica/actions";
import * as series from "@/app/(app)/series/picker-actions";
import * as usuario from "@/app/u/[username]/actions";

/**
 * The server actions the native app may call: the ones any signed-in browser can already call. Sign-in, sign-up, recovery
 * (their own routes) and the admin panel are not here.
 */
export const ACTIONS = {
  amigos, avatar, cantidad, cardio, comentarios, cuerpo, deudas, entrenamiento, grupos, habitoFoto, habitos, mapa, metas,
  multas, notificaciones, perfil, practica, registros, retos, rutinas, series, social, tiempo, usuario, visto,
};
export type Actions = typeof ACTIONS;

export function findAction(name: unknown): ((...args: unknown[]) => Promise<unknown>) | null {
  if (typeof name !== "string") return null;
  const [group, fn, extra] = name.split(".");
  if (!fn || extra !== undefined || !Object.hasOwn(ACTIONS, group)) return null;
  const mod = ACTIONS[group as keyof Actions] as Record<string, unknown>;
  const found = Object.prototype.hasOwnProperty.call(mod, fn) ? mod[fn] : null;
  return typeof found === "function" ? (found as (...args: unknown[]) => Promise<unknown>) : null;
}
