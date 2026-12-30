import * as FileSystem from "expo-file-system/legacy";
import { getLook, setLook } from "./store";

/** The own background photo lives in the app's documents and never leaves the phone. The folder's path can change with an update, so only the name is kept. */
export const photoUri = (name: string): string => `${FileSystem.documentDirectory ?? ""}${name}`;

export async function saveBackgroundPhoto(from: string): Promise<void> {
  const previous = getLook().photo;
  const name = `bg-photo-${Date.now()}.jpg`; // a new name each time: the picture cache goes by path
  await FileSystem.copyAsync({ from, to: photoUri(name) });
  setLook({ photo: name, background: "foto" });
  if (previous) await FileSystem.deleteAsync(photoUri(previous), { idempotent: true }).catch(() => undefined);
}
