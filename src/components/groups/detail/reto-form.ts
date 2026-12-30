/** Pure pieces of the admin forms (reto, group, commitment), shared with the native app. */
import type { GroupCommitment, GroupReto, GroupRetoEntry } from "@/lib/groups-contract";
import { GROUP_LIMITS } from "@/lib/groups-contract";
import { validateCommitment, validateEdit, type GroupEditFields } from "./group-view";

export const FINE_RETO_COPY =
  "La multa ahora pide todos los retos. Puedes dejar la multa desde el próximo lunes.";

export const EMPTY_MARCA: GroupReto = { kind: "marca", name: "", icon: "target", targetPerWeek: 3, requiresPhoto: false, approvalsNeeded: 1 };
const CANTIDAD_Q = { unit: "times" as const, label: null, target: 1, step: 1, display: "base" as const, glassMl: 250 };

export function asMarca(reto: GroupReto): Extract<GroupReto, { kind: "marca" }> {
  return reto.kind === "marca" ? reto : { kind: "marca", name: reto.name, icon: reto.icon, targetPerWeek: 3, requiresPhoto: false, approvalsNeeded: 1 };
}

export function asCantidad(reto: GroupReto): Extract<GroupReto, { kind: "cantidad" }> {
  return reto.kind === "cantidad" ? reto : { kind: "cantidad", name: reto.name, icon: reto.icon, quantity: CANTIDAD_Q };
}

/** A live reto as the fields of its form. */
export function retoOf(entry: GroupRetoEntry): GroupReto {
  if (entry.kind === "cantidad") return { kind: "cantidad", name: entry.name, icon: entry.icon, quantity: entry.quantity };
  return {
    kind: "marca",
    name: entry.name,
    icon: entry.icon,
    targetPerWeek: entry.targetPerWeek,
    requiresPhoto: entry.requiresPhoto,
    approvalsNeeded: entry.approvalsNeeded,
  };
}

export function prepareEdit(f: GroupEditFields): { ok: true; fields: GroupEditFields } | { ok: false; error: string } {
  const error = validateEdit(f);
  return error ? { ok: false, error } : { ok: true, fields: { ...f, name: f.name.trim(), description: f.description.trim() } };
}

export const stepTarget = (n: number, delta: number): number =>
  Math.min(GROUP_LIMITS.targetMax, Math.max(GROUP_LIMITS.targetMin, n + delta));

export function prepareCommitment(
  c: GroupCommitment,
): { ok: true; commitment: GroupCommitment } | { ok: false; error: string } {
  const error = validateCommitment(c);
  return error ? { ok: false, error } : { ok: true, commitment: { ...c, name: c.name.trim() } };
}
