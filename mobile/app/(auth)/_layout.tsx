import { Redirect, Stack, usePathname } from "expo-router";
import { isEntry, landingPath } from "../../src/auth/pending";
import { useSession } from "../../src/auth/session";
import { useTheme } from "../../src/theme/ThemeProvider";

/** With a session, the entry screens send the person on; the recovery ones stay (choosing a password needs the session). */
export default function AuthLayout() {
  const { colors } = useTheme();
  const { status } = useSession().state;
  const pathname = usePathname();
  if (status === "signedIn" && isEntry(pathname)) return <Redirect href={landingPath() as never} />;
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }} />;
}
