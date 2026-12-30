import { useLocalSearchParams } from "expo-router";
import { env } from "../lib/env";
import { useOpen } from "../nav/open-path";
import { Screen } from "../ui";
import { openSession } from "./guest-api";
import { loginRequest } from "./login-client";
import { LoginForm, type SubmitResult } from "./LoginForm";
import { KanjiWatermark } from "./parts";

async function submit(identifier: string, password: string): Promise<SubmitResult> {
  const r = await loginRequest(env().apiUrl, identifier, password);
  if (!r.ok) return r;
  // once the session is in, the (auth) layout sends the person to where they were going
  return (await openSession(r.session)) ? { ok: true } : { ok: false, error: "No se pudo iniciar sesión. Inténtalo de nuevo." };
}

export function LoginScreen() {
  const open = useOpen();
  const { notice, error } = useLocalSearchParams<{ notice?: string; error?: string }>();
  const message = error === "perfil" ? "No encontramos tu perfil. Inicia sesión de nuevo o crea una cuenta." : notice === "cuenta-lista" ? "Tu cuenta está lista. Inicia sesión." : undefined;
  return (
    <Screen back="/bienvenida">
      <KanjiWatermark />
      <LoginForm onSubmit={submit} notice={message} onForgotPassword={() => open("/recuperar")} onCreateAccount={() => open("/registro")} />
    </Screen>
  );
}
