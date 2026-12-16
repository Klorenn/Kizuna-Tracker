"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { uploadAvatar } from "@/app/(app)/perfil/actions";
import { usePhotoPicker } from "@/components/PhotoPicker";
import { assertOnline } from "@/lib/offline-copy";
import { AVATAR_COMPRESSION } from "./avatar-compression";

/**
 * Profile photo picker: the app's own sheet (camera or gallery), framed with the fingers as a
 * square, compressed to 256 px in the browser, re-validated and stripped of EXIF on the server.
 * Needs network (no offline queue). Render `input` once and call `pick()` from a button.
 */
export function useAvatarUpload(onUploaded?: () => void) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, start] = useTransition();

  function upload(photo: Blob) {
    setError(null);
    start(async () => {
      try {
        // loaded on demand: the library (~20 kB gz) is only needed when someone actually uploads
        const { default: imageCompression } = await import("browser-image-compression");
        const framed = new File([photo], "avatar.jpg", { type: "image/jpeg" });
        const small = await imageCompression(framed, { ...AVATAR_COMPRESSION });
        const jpeg = new File([small], "avatar.jpg", { type: "image/jpeg" });
        const r = await uploadAvatar(jpeg);
        if (!r.ok) setError(r.error);
        else {
          router.refresh();
          onUploaded?.();
        }
      } catch {
        setError("No pudimos procesar la foto. Inténtalo con otra.");
      }
    });
  }

  const picker = usePhotoPicker({ title: "Foto de perfil", aspect: 1, round: true, outWidth: 512, onPhoto: upload });
  function pick() {
    if (!assertOnline(setError)) return;
    picker.open();
  }
  return { input: picker.ui, pick, busy, error };
}
