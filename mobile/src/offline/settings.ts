import { createMMKV } from "react-native-mmkv";
import type { QueryClient } from "@tanstack/react-query";
import * as Crypto from "expo-crypto";
import type { WeightRow } from "@/app/(app)/perfil/body-data";
import type { NotifyPref, NotifyPrefs } from "@/lib/notify-prefs";
import type { ViewerProfile } from "@/lib/viewer";
import { ActionError, actions } from "../api/actions";
import { offlineNow } from "../hoy/online";
import { addRefusal } from "../hoy/store";
import { supabase } from "../lib/supabase";
import { awaitOutcome, settleOutcome, type Outcome } from "./outcomes";

/**
 * What Ajustes and Cuerpo save (MMKV id `settings-queue`). Every change is a final value, so only the last one of each kind
 * waits, it is safe to repeat, and none depends on another: one the server refuses does not hold the rest.
 */
export type SettingChange =
  | { kind: "name"; firstName: string; lastName: string }
  | { kind: "reminder"; time: string }
  | { kind: "notify"; pref: NotifyPref; value: boolean }
  | { kind: "discoverable"; value: boolean }
  | { kind: "avatar"; preset: number }
  | { kind: "weight"; date: string; kg: number }
  | { kind: "weight-delete"; date: string; id: string }
  | { kind: "height"; cm: number | null };
type Queued = { id: string; at: string; change: SettingChange };
type Stored = { userId: string; list: Queued[] };

const KEY = "queue";
let store: ReturnType<typeof createMMKV> | null | undefined;
let generation = 0;
const listeners = new Set<() => void>();

function disk() {
  if (store === undefined) {
    try {
      store = createMMKV({ id: "settings-queue" });
    } catch {
      store = null;
    }
  }
  return store;
}

function read(userId: string): Queued[] {
  try {
    const saved = JSON.parse(disk()?.getString(KEY) ?? "null") as Stored | null;
    return saved?.userId === userId && Array.isArray(saved.list) ? saved.list : [];
  } catch {
    return [];
  }
}

function write(userId: string, list: Queued[]): boolean {
  try {
    const d = disk();
    if (!d) return false;
    d.set(KEY, JSON.stringify({ userId, list } satisfies Stored));
  } catch {
    return false;
  }
  for (const l of [...listeners]) l();
  return true;
}

export function subscribeSettings(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}
export const settingsWaiting = (userId: string): number => read(userId).length;

/** Logout: nothing of this account stays, and nothing in flight writes it back. */
export function clearSettings(): void {
  generation += 1;
  try {
    disk()?.remove(KEY);
  } catch {
    // logout still finishes
  }
  for (const l of [...listeners]) l();
}

const slotOf = (c: SettingChange) => (c.kind === "notify" ? `notify:${c.pref}` : c.kind === "weight" || c.kind === "weight-delete" ? `weight:${c.date}` : c.kind);
const LABEL: Record<SettingChange["kind"], string> = {
  name: "Tu nombre", reminder: "Hora de recordatorio", notify: "Tus avisos", discoverable: "Tu privacidad", avatar: "Tu avatar", weight: "Tu peso", "weight-delete": "Tu peso", height: "Tu altura",
};
/** The row a weight shows before the server gives it an id. */
const localWeight = (date: string) => `queued:${date}`;

const PREF_FIELD: Record<NotifyPref, keyof NotifyPrefs> = { streak_risk: "streakRisk", weekly_summary: "weeklySummary", reminder: "reminder", social: "social" };

function onProfile(p: ViewerProfile, c: SettingChange): ViewerProfile {
  if (c.kind === "name") return { ...p, firstName: c.firstName, lastName: c.lastName };
  if (c.kind === "reminder") return { ...p, reminderTime: c.time };
  if (c.kind === "avatar") return { ...p, avatarPreset: c.preset };
  if (c.kind === "height") return { ...p, heightCm: c.cm };
  return p;
}

function onWeights(rows: WeightRow[], c: SettingChange): WeightRow[] {
  if (c.kind === "weight-delete") return rows.filter((r) => r.id !== c.id && r.date !== c.date);
  if (c.kind !== "weight") return rows;
  const old = rows.find((r) => r.date === c.date);
  return [...rows.filter((r) => r.date !== c.date), { id: old?.id ?? localWeight(c.date), date: c.date, kg: c.kg }].sort((a, b) => b.date.localeCompare(a.date));
}

type Screens = { profile?: ViewerProfile; notify?: NotifyPrefs | null; discoverable?: boolean | null; body?: WeightRow[] | null };

function applyChange(key: string, data: unknown, c: SettingChange): unknown {
  if (key === "viewer") return onProfile(data as ViewerProfile, c);
  const d = data as Screens;
  return {
    ...d,
    ...(d.profile ? { profile: onProfile(d.profile, c) } : {}),
    ...(d.notify && c.kind === "notify" ? { notify: { ...d.notify, [PREF_FIELD[c.pref]]: c.value } } : {}),
    ...(typeof d.discoverable === "boolean" && c.kind === "discoverable" ? { discoverable: c.value } : {}),
    ...(d.body ? { body: onWeights(d.body, c) } : {}),
  };
}

const SCREENS = ["viewer", "ajustes", "perfil"];

/** A saved screen as it was just read, with what this phone still has to send on top. */
export function withSettings<T>(userId: string, key: readonly unknown[], data: T): T {
  const screen = key.length === 1 && typeof key[0] === "string" && SCREENS.includes(key[0]) ? key[0] : null;
  if (!screen || !data) return data;
  return read(userId).reduce<unknown>((d, q) => applyChange(screen, d, q.change), data) as T;
}

type Answer = { ok: true } | { ok: false; error: string };

async function send(userId: string, c: SettingChange): Promise<Answer> {
  switch (c.kind) {
    case "name":
    case "reminder": {
      // one action saves both: the other part is the server's, never an old copy of this phone
      const { data, error } = await supabase().from("profiles").select("first_name,last_name,reminder_time").eq("id", userId).single();
      if (error) throw new ActionError("offline", error.message);
      const now = { firstName: data.first_name, lastName: data.last_name, reminderTime: String(data.reminder_time).slice(0, 5) };
      return actions.perfil.updateSettings(c.kind === "name" ? { ...now, firstName: c.firstName, lastName: c.lastName } : { ...now, reminderTime: c.time });
    }
    case "notify":
      return actions.perfil.setNotifyPref(c.pref, c.value);
    case "discoverable":
      return actions.perfil.setDiscoverable(c.value);
    case "avatar":
      return actions.avatar.setAvatarPreset(c.preset);
    case "weight":
      return actions.cuerpo.logBodyWeight({ kg: c.kg, date: c.date });
    case "weight-delete": {
      const r = await actions.cuerpo.deleteBodyWeight(c.id);
      // already gone is what the person wanted
      return !r.ok && r.error === "Ese registro ya no existe." ? { ok: true } : r;
    }
    case "height":
      return actions.cuerpo.setHeight(c.cm);
  }
}

let flight: { userId: string; promise: Promise<boolean> } | null = null;

async function run(userId: string): Promise<boolean> {
  const gen = generation;
  const tried = new Set<string>();
  for (;;) {
    const next = read(userId).find((q) => !tried.has(q.id));
    if (!next) return read(userId).length === 0;
    tried.add(next.id);
    let answer: Answer;
    try {
      answer = await send(userId, next.change);
    } catch (e) {
      // the server had trouble with this one: the others do not wait for it
      if (e instanceof ActionError && e.kind === "server") continue;
      return false;
    }
    if (gen !== generation) return false;
    write(userId, read(userId).filter((q) => q.id !== next.id));
    const heard = settleOutcome(next.id, answer.ok ? null : answer.error);
    if (!answer.ok && !heard) addRefusal(userId, { id: `setting:${slotOf(next.change)}`, habitId: "", name: LABEL[next.change.kind], reason: answer.error, at: new Date().toISOString() });
  }
}

/** Sends what waits, oldest first. True when nothing is left. */
export function flushSettings(userId: string): Promise<boolean> {
  if (flight?.userId === userId) return flight.promise;
  const promise = run(userId).finally(() => {
    if (flight?.promise === promise) flight = null;
  });
  flight = { userId, promise };
  return promise;
}

/** Keeps the change on the phone, shows it on every saved screen, and sends it now if there is network. */
export async function submitSetting(client: QueryClient, userId: string, change: SettingChange): Promise<Outcome> {
  const id = Crypto.randomUUID();
  const rest = read(userId).filter((q) => slotOf(q.change) !== slotOf(change));
  // a weight that never left the phone has nothing to delete on the server
  const local = change.kind === "weight-delete" && change.id === localWeight(change.date);
  const before = SCREENS.map((screen) => [screen, client.getQueryData([userId, screen])] as const);
  let kept = false;
  // waiting starts before it is queued: with network, the open app sends it in the same instant
  const outcome = await awaitOutcome(id, async () => {
    kept = write(userId, local ? rest : [...rest, { id, at: new Date().toISOString(), change }]);
    if (!kept) return;
    for (const [screen, old] of before) if (old) client.setQueryData([userId, screen], applyChange(screen, old, change));
    if (local || (await offlineNow())) return;
    await flushSettings(userId);
    // it joined a pass that was already ending
    if (read(userId).some((q) => q.id === id)) await flushSettings(userId);
  });
  if (!kept) return { ok: false, error: "No pudimos guardar los cambios en este teléfono. Inténtalo de nuevo." };
  // refused: the screens go back to what they showed until they read again
  if (!outcome.ok) for (const [screen, old] of before) if (old) client.setQueryData([userId, screen], old);
  return outcome;
}
