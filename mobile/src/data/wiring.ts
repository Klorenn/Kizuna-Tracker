import NetInfo from "@react-native-community/netinfo";
import { focusManager, onlineManager } from "@tanstack/react-query";
import Constants from "expo-constants";
import { AppState } from "react-native";
import { createMMKV } from "react-native-mmkv";
import { wireConnectivity } from "./connectivity";
import { clearPersistedCache, persistOptions, type Kv } from "./persist";
import { createQueryClient } from "./query-client";

const mmkv = createMMKV({ id: "cache" });

/** The MMKV instance of the saved screens. */
export const cacheKv: Kv = { get: (k) => mmkv.getString(k) ?? null, set: (k, v) => mmkv.set(k, v), remove: (k) => void mmkv.remove(k) };

wireConnectivity({ netInfo: NetInfo, appState: AppState, onlineManager, focusManager });

export const queryClient = createQueryClient();
export const persist = persistOptions(cacheKv, Constants.expoConfig?.version ?? "0");

/** Logout: the copies in memory go first, or the persister would write them back. */
export function clearSavedScreens(): void {
  queryClient.clear();
  clearPersistedCache(cacheKv);
}
