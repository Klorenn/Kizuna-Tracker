import { usePathname, useGlobalSearchParams } from "expo-router";
import { useEffect, useRef } from "react";
import { createMMKV } from "react-native-mmkv";
import { postSignupPath, returnPathOf } from "@/lib/auth-return";
import { routeFor } from "../nav/routes";
import { useSession } from "./session";

/**
 * Where a person who arrived signed out wanted to go (an invitation, a profile): kept on the phone while they log in or
 * create the account, by the web's own `?next=` rule, and used once.
 */
const kv = createMMKV({ id: "auth-return" });
const KEY = "next";
/** Entering here with a session makes no sense: the (auth) layout sends the person on. */
const ENTRY = ["/bienvenida", "/login", "/registro"];
export const isEntry = (pathname: string) => ENTRY.includes(pathname);

let signedUp = false;
/** The next session opened is a new account's: it lands on /listo unless an invitation waits. */
export const markSignedUp = () => void (signedUp = true);

export const rememberReturn = (path: string): void => {
  const next = returnPathOf(path.replace(/^\/u\//, "/@"));
  if (next) kv.set(KEY, next);
};
export const landingPath = (): string => {
  const next = kv.getString(KEY);
  return routeFor(signedUp ? postSignupPath(next) : (returnPathOf(next) ?? "/")) ?? "/";
};
export const forgetReturn = (): void => {
  signedUp = false;
  kv.remove(KEY);
};

/** Mounted once at the root: watches where a signed-out person tried to go, and forgets it once they are in. */
export function ReturnPath() {
  const pathname = usePathname();
  const { next } = useGlobalSearchParams<{ next?: string }>();
  const { status } = useSession().state;
  const leaving = useRef(false);
  useEffect(() => {
    if (status === "signedIn") leaving.current = true;
    // someone who signs out is not "on their way" to the screen they left
    if (status === "signedOut" && leaving.current) {
      leaving.current = !isEntry(pathname);
      return;
    }
    if (status === "signedOut") rememberReturn(isEntry(pathname) && typeof next === "string" ? next : pathname);
    if (status === "signedIn" && !isEntry(pathname)) forgetReturn();
  }, [status, pathname, next]);
  return null;
}
