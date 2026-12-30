import * as FileSystem from "expo-file-system/legacy";
import type { PlacePick } from "@/domain/outings";
import { PHOTO_SAVE_ERROR } from "@/lib/photo-copy";
import { ActionError, NEEDS_NET } from "../api/actions";
import { env } from "../lib/env";
import { supabase } from "../lib/supabase";

/** The map's calls that are not a database read or a server action: place search, addresses and photos (the bucket is private). */
const TIMEOUT_MS = 20_000;

async function bearer(): Promise<Record<string, string>> {
  const token = (await supabase().auth.getSession()).data.session?.access_token;
  if (!token) throw new ActionError("session", "Inicia sesión para continuar.");
  return { Authorization: `Bearer ${token}` };
}

async function call<T>(path: string, body?: unknown): Promise<T> {
  const headers = await bearer();
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), TIMEOUT_MS);
  try {
    const init = body === undefined ? { headers } : { method: "POST", headers: { ...headers, "Content-Type": "application/json" }, body: JSON.stringify(body) };
    const res = await fetch(`${env().apiUrl}/api/m/${path}`, { ...init, signal: stop.signal });
    if (!res.ok) throw new Error(`${path.split("?")[0]} ${res.status}`);
    return (await res.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

export async function searchPlaces(q: string): Promise<PlacePick[]> {
  const { places } = await call<{ places?: PlacePick[] }>(`places/search?q=${encodeURIComponent(q)}`);
  return Array.isArray(places) ? places : [];
}

/** The address of a saved place, or null when there is none. */
export async function addressAt(lat: number, lng: number): Promise<string | null> {
  const { address } = await call<{ address?: string | null }>(`places/address?lat=${lat}&lng=${lng}`);
  return address?.trim() || null;
}

/** Outing id -> photo URL. The URLs last five minutes. */
export async function photoUrls(ids: string[]): Promise<Record<string, string>> {
  if (ids.length === 0) return {};
  return (await call<{ photos: Record<string, string> }>("outings/photos", { ids })).photos;
}

export async function uploadOutingPhoto(outingId: string, uri: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const headers = await bearer();
  let res: FileSystem.FileSystemUploadResult;
  try {
    // not fetch: Expo's does not take a { uri } file in a FormData
    res = await FileSystem.uploadAsync(`${env().apiUrl}/api/m/outings/${outingId}/photo`, uri, {
      httpMethod: "POST",
      uploadType: FileSystem.FileSystemUploadType.MULTIPART,
      fieldName: "file",
      mimeType: "image/jpeg",
      headers,
    });
  } catch {
    throw new ActionError("offline", NEEDS_NET);
  }
  if (res.status === 200) return { ok: true };
  let error: unknown;
  try {
    error = (JSON.parse(res.body) as { error?: unknown }).error;
  } catch {
    // not our JSON (a proxy page): the plain line
  }
  return { ok: false, error: typeof error === "string" && error ? error : PHOTO_SAVE_ERROR };
}
