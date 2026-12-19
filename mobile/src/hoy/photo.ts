import * as Crypto from "expo-crypto";
import * as FileSystem from "expo-file-system/legacy";
import { manipulateAsync, SaveFormat } from "expo-image-manipulator";
import * as ImagePicker from "expo-image-picker";
import {
  MAX_PHOTO_BYTES,
  PHOTO_CHECKIN_INITIAL_QUALITY,
  PHOTO_CHECKIN_MAX_EDGE,
  PHOTO_NOT_JPEG,
  PHOTO_SAVE_ERROR,
  PHOTO_SEND_FAILED,
  PHOTO_TOO_BIG,
} from "@/lib/photo-copy";
import { env } from "../lib/env";
import { supabase } from "../lib/supabase";
import type { RpcReply } from "./send";
import type { PhotoOp } from "./types";

/**
 * Proof photos taken on this phone. The JPEG lives in the app documents folder until the
 * outbox sends it to `/api/m/checkins/photo`. The camera is the system one; the gallery is not used.
 */

const DIR = "hoy-photos";

function photosDir(): string | null {
  const root = FileSystem.documentDirectory;
  return root ? `${root}${DIR}/` : null;
}

export async function forgetPhoto(uri: string): Promise<void> {
  if (!uri) return;
  await FileSystem.deleteAsync(uri, { idempotent: true }).catch(() => {});
}

async function fileSize(uri: string): Promise<number | null> {
  const info = await FileSystem.getInfoAsync(uri, { size: true });
  return info.exists && typeof info.size === "number" ? info.size : null;
}

async function looksLikeJpeg(uri: string): Promise<boolean> {
  try {
    const head = await FileSystem.readAsStringAsync(uri, {
      encoding: FileSystem.EncodingType.Base64,
      position: 0,
      length: 3,
    });
    return head.startsWith("/9j/");
  } catch {
    return false;
  }
}

async function jpegUnderLimit(uri: string): Promise<string> {
  const qualities = [PHOTO_CHECKIN_INITIAL_QUALITY, 0.8, 0.65, 0.5];
  let current = uri;
  try {
    // Keep the camera JPEG when it already fits: a second encode is what made the proof look soft.
    if (await looksLikeJpeg(uri)) {
      const size = await fileSize(uri);
      const meta = await manipulateAsync(uri, [], { compress: 1, format: SaveFormat.JPEG });
      const edge = Math.max(meta.width, meta.height);
      if (size != null && size <= MAX_PHOTO_BYTES && edge <= PHOTO_CHECKIN_MAX_EDGE) return uri;
      current = meta.uri;
      const actions =
        edge > PHOTO_CHECKIN_MAX_EDGE
          ? [meta.width >= meta.height ? { resize: { width: PHOTO_CHECKIN_MAX_EDGE } } : { resize: { height: PHOTO_CHECKIN_MAX_EDGE } }]
          : [];
      for (const quality of qualities) {
        const next = await manipulateAsync(current, actions, {
          compress: quality,
          format: SaveFormat.JPEG,
        });
        current = next.uri;
        const nextSize = await fileSize(current);
        if (nextSize != null && nextSize <= MAX_PHOTO_BYTES) return current;
      }
      throw new Error(PHOTO_TOO_BIG);
    }
    const meta = await manipulateAsync(current, [], { compress: 1, format: SaveFormat.JPEG });
    current = meta.uri;
    const edge = Math.max(meta.width, meta.height);
    const actions =
      edge > PHOTO_CHECKIN_MAX_EDGE
        ? [meta.width >= meta.height ? { resize: { width: PHOTO_CHECKIN_MAX_EDGE } } : { resize: { height: PHOTO_CHECKIN_MAX_EDGE } }]
        : [];
    for (const quality of qualities) {
      const next = await manipulateAsync(current, actions, {
        compress: quality,
        format: SaveFormat.JPEG,
      });
      current = next.uri;
      const size = await fileSize(current);
      if (size != null && size <= MAX_PHOTO_BYTES) return current;
    }
  } catch (e) {
    if (e instanceof Error && e.message === PHOTO_TOO_BIG) throw e;
    if (!(await looksLikeJpeg(uri))) throw new Error(PHOTO_SAVE_ERROR);
    const size = await fileSize(uri);
    if (size != null && size <= MAX_PHOTO_BYTES) return uri;
    throw new Error(PHOTO_SAVE_ERROR);
  }
  throw new Error(PHOTO_TOO_BIG);
}

async function storeJpeg(source: string): Promise<{ uri: string } | { error: string }> {
  const dir = photosDir();
  if (!dir) return { error: PHOTO_SAVE_ERROR };
  try {
    await FileSystem.makeDirectoryAsync(dir, { intermediates: true });
    const jpeg = await jpegUnderLimit(source);
    const dest = `${dir}${Crypto.randomUUID()}.jpg`;
    await FileSystem.copyAsync({ from: jpeg, to: dest });
    return { uri: dest };
  } catch (error) {
    if (error instanceof Error && error.message === PHOTO_TOO_BIG) return { error: PHOTO_TOO_BIG };
    return { error: PHOTO_SAVE_ERROR };
  }
}

function assetUri(result: ImagePicker.ImagePickerResult | ImagePicker.ImagePickerErrorResult | null): string | null {
  if (!result || !("canceled" in result) || result.canceled) return null;
  return result.assets?.[0]?.uri ?? null;
}

/** Opens the camera, writes a JPEG, and returns its file URI. Null when the person cancels. */
export async function takeProofPhoto(): Promise<{ uri: string } | { error: string } | null> {
  const permission = await ImagePicker.requestCameraPermissionsAsync();
  if (!permission.granted) return { error: "Kizuna necesita la cámara para la foto de prueba." };
  const shot = await ImagePicker.launchCameraAsync({
    mediaTypes: ["images"],
    quality: 1,
    cameraType: ImagePicker.CameraType.back,
    exif: false,
  });
  const uri = assetUri(shot);
  if (!uri) return null;
  return storeJpeg(uri);
}

/** Android can kill the activity while the camera is open. The photo is still waiting here. */
export async function recoverProofPhoto(): Promise<{ uri: string } | { error: string } | null> {
  const pending = await ImagePicker.getPendingResultAsync();
  const uri = assetUri(pending);
  if (!uri) return null;
  return storeJpeg(uri);
}

function replyFromStatus(status: number, error: string): RpcReply {
  if (status === 200) return { ok: true };
  if (status === 401 || status === 502 || status === 411) return { ok: false, error, retry: true };
  if (status === 400 || status === 403 || status === 404 || status === 413 || status === 415) return { ok: false, error };
  return { ok: false, error, retry: true };
}

/** Sends one stored JPEG. A missing file is a final drop; a dropped network keeps the op. */
export async function sendPhoto(op: PhotoOp): Promise<RpcReply> {
  const info = await FileSystem.getInfoAsync(op.uri);
  if (!info.exists) return { ok: false, error: PHOTO_NOT_JPEG };
  const token = (await supabase().auth.getSession()).data.session?.access_token;
  if (!token) return { ok: false, error: "not_authenticated", retry: true };
  try {
    // Multipart upload sets Content-Length. The photo route refuses a body without it.
    const response = await FileSystem.uploadAsync(`${env().apiUrl}/api/m/checkins/photo`, op.uri, {
      httpMethod: "POST",
      uploadType: FileSystem.FileSystemUploadType.MULTIPART,
      fieldName: "file",
      mimeType: "image/jpeg",
      parameters: op.itemId ? { itemId: op.itemId } : { habitId: op.habitId },
      headers: { Authorization: `Bearer ${token}` },
    });
    let error = PHOTO_SEND_FAILED;
    try {
      const json = JSON.parse(response.body) as { status?: number; error?: string };
      if (json.status === 200) return { ok: true };
      if (typeof json.error === "string" && json.error) error = json.error;
      return replyFromStatus(json.status ?? response.status, error);
    } catch {
      return replyFromStatus(response.status, error);
    }
  } catch {
    return { ok: false, error: PHOTO_SEND_FAILED, retry: true };
  }
}
