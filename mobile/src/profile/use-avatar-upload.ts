import { manipulateAsync, SaveFormat } from "expo-image-manipulator";
import type { ReactNode } from "react";
import { AVATAR_COMPRESSION } from "@/components/profile/avatar-compression";
import { actions, file } from "../api/actions";
import { useAction } from "../api/use-action";
import { usePhotoPicker } from "../logs/PhotoPicker";

/** Profile photo: camera or gallery, framed as a square, sent as a 256 px JPEG. Render `ui` once and call `pick()`. */
export function useAvatarUpload(onUploaded?: () => void): { ui: ReactNode; pick: () => void; busy: boolean; error: string | null } {
  const upload = useAction();
  const picker = usePhotoPicker({
    title: "Foto de perfil",
    aspect: 1,
    round: true,
    outWidth: 512,
    onPhoto: async (photo) => {
      const px = AVATAR_COMPRESSION.maxWidthOrHeight;
      const small = await manipulateAsync(photo.uri, [{ resize: { width: px, height: px } }], { compress: 0.85, format: SaveFormat.JPEG }).catch(() => null);
      if (!small) return upload.setError("No pudimos procesar la foto. Inténtalo con otra.");
      void upload.run(() => actions.perfil.uploadAvatar(file({ uri: small.uri, name: "avatar.jpg", type: "image/jpeg" })), { success: onUploaded });
    },
  });
  return { ui: picker.ui, pick: picker.open, busy: upload.pending, error: upload.error };
}
