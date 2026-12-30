import Constants from "expo-constants";
import * as Notifications from "expo-notifications";
import { createMMKV } from "react-native-mmkv";
import { env } from "../lib/env";
import { supabase } from "../lib/supabase";
import { pushTokenStatus } from "./push-api";
import { createPushRegistrar } from "./registrar";
import { createPushReporter } from "./report-error";

const mmkv = createMMKV({ id: "push" });

// A push that arrives with the app open is shown too (the default is to drop it).
Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
});

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Session JWT, refreshed when it is missing or about to expire. Null when nobody is signed in. */
async function accessToken(forceRefresh = false): Promise<string | null> {
  const auth = supabase().auth;
  if (forceRefresh) {
    const refreshed = await auth.refreshSession();
    if (refreshed.data.session?.access_token) return refreshed.data.session.access_token;
  }
  const { data } = await auth.getSession();
  const session = data.session;
  if (!session?.access_token) return null;
  const expiresAt = (session.expires_at ?? 0) * 1000;
  if (expiresAt > 0 && expiresAt < Date.now() + 90_000) {
    const refreshed = await auth.refreshSession();
    return refreshed.data.session?.access_token ?? session.access_token;
  }
  return session.access_token;
}

async function postToken(method: "POST" | "DELETE", token: string): Promise<boolean> {
  let jwt = await accessToken();
  if (!jwt) {
    await sleep(300);
    jwt = await accessToken();
  }
  if (!jwt) return false;

  let status = await pushTokenStatus(env().apiUrl, method, jwt, token);
  if (status === 401) {
    jwt = (await accessToken(true)) ?? jwt;
    status = await pushTokenStatus(env().apiUrl, method, jwt, token);
  }
  if (status !== 200 && (status === 0 || status >= 500)) {
    await sleep(400);
    jwt = (await accessToken()) ?? jwt;
    status = await pushTokenStatus(env().apiUrl, method, jwt, token);
  }
  return status === 200;
}

/** The device's push: default channel, in-context permission, Expo token on /api/m/push-token (bearer). */
export const pushRegistrar = createPushRegistrar({
  notifications: Notifications,
  api: { register: (token) => postToken("POST", token), unregister: (token) => postToken("DELETE", token) },
  store: { get: (k) => mmkv.getString(k) ?? null, set: (k, v) => mmkv.set(k, v), remove: (k) => void mmkv.remove(k) },
  projectId: (Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined)?.eas?.projectId ?? "",
  report: (stage, error) => void reporter()(stage, error),
});

/** How the app names itself to the server's error reports: KizunaNative/<major of the app version>. */
function nativeUserAgentName(version: string | undefined): string {
  const major = Number.parseInt(version ?? "", 10);
  return `KizunaNative/${Number.isFinite(major) && major > 0 ? major : 1}`;
}

let lazyReporter: ReturnType<typeof createPushReporter> | null = null;
function reporter() {
  lazyReporter ??= createPushReporter(env().apiUrl, nativeUserAgentName(Constants.expoConfig?.version));
  return lazyReporter;
}
