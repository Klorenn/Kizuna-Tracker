import { createMMKV } from "react-native-mmkv";
import { useState } from "react";

/** Small facts about this phone (a dismissed card, a notice already seen). They outlive a logout, like the web's localStorage. */
const kv = createMMKV({ id: "device-flags" });
export const readFlag = (key: string): string | null => kv.getString(key) ?? null;
export const writeFlag = (key: string, value = "1"): void => kv.set(key, value);

/** `const [seen, markSeen] = useFlag("kizuna:x")` */
export function useFlag(key: string): [boolean, () => void] {
  const [, redraw] = useState(0);
  return [readFlag(key) !== null, () => { writeFlag(key); redraw((n) => n + 1); }];
}
