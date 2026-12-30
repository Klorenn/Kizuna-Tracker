import { Redirect, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { MIN_PASSWORD_LENGTH } from "@/lib/signup";
import { supabase } from "../lib/supabase";
import { useOpen } from "../nav/open-path";
import { useTheme } from "../theme/ThemeProvider";
import { Button, FieldNote, Input, Txt, useBack } from "../ui";
import { CONNECTION_ERROR, guestRequest, openSession } from "./guest-api";
import { AuthFrame, PasswordToggle, StepTitle } from "./parts";

type Sent = { ok: true; message: string } | { ok: false; error: string };

/** One request at a time, with its message. `work` returns the error to show, or null. */
function useSubmit(work: () => Promise<string | null>) {
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const submit = async () => {
    if (pending) return;
    setPending(true);
    setError(null);
    setError(await work().catch(() => CONNECTION_ERROR));
    setPending(false);
  };
  return { error, pending, submit: () => void submit() };
}

/** /recuperar: asks for the e-mail with the link. */
export function RecuperarScreen() {
  const { colors, radius } = useTheme();
  const back = useBack("/login");
  const expired = useLocalSearchParams<{ error?: string }>().error === "enlace";
  const [identifier, setIdentifier] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const { error, pending, submit } = useSubmit(async () => {
    setMessage(null);
    const r = await guestRequest<Sent>("recover", { identifier });
    if (!r.ok) return r.error;
    if (!r.value?.ok) return r.value?.error ?? CONNECTION_ERROR;
    setMessage(r.value.message);
    return null;
  });
  const empty = identifier.trim() === "";
  return (
    <AuthFrame onBack={back}>
      <StepTitle title="Recuperar contraseña" subtitle="Te enviamos un enlace si hay una cuenta con ese correo." />
      {expired ? (
        <View accessibilityRole="alert" style={{ paddingHorizontal: 14, paddingVertical: 12, borderRadius: radius.md, backgroundColor: colors.alertSoft }}>
          <Txt>Ese enlace venció o ya se usó. Pide uno nuevo aquí abajo y ábrelo apenas llegue.</Txt>
        </View>
      ) : null}
      <Input label="Correo o @usuario" autoFocus autoCapitalize="none" autoCorrect={false} keyboardType="email-address" autoComplete="username" returnKeyType="send" value={identifier} onChangeText={setIdentifier} onSubmitEditing={() => !empty && submit()} error={error} />
      <Button label={pending ? "Enviando…" : "Enviar enlace"} pending={pending} disabled={empty} onPress={submit} />
      {message ? <Txt accessibilityLiveRegion="polite">{message}</Txt> : null}
    </AuthFrame>
  );
}

const TOKEN = /^[A-Za-z0-9_-]{16,200}$/;

/** /recuperar/confirmar: the e-mail's link, when it opens in the app. The one-time link is spent only on the tap. */
export function ConfirmarScreen() {
  const open = useOpen();
  const back = useBack("/login");
  const token = useLocalSearchParams<{ token_hash?: string }>().token_hash;
  const { error, pending, submit } = useSubmit(async () => {
    const r = await guestRequest<{ ok: false; error: string }>("recover", { token });
    if (!r.ok) return r.error;
    if (r.value) return r.value.error;
    if (!r.session || !(await openSession(r.session))) return CONNECTION_ERROR;
    open("/recuperar/nueva", "replace");
    return null;
  });
  if (typeof token !== "string" || !TOKEN.test(token)) return <Redirect href="/recuperar?error=enlace" />;
  return (
    <AuthFrame onBack={back}>
      <StepTitle title="Recupera tu contraseña" subtitle="Toca continuar para elegir una contraseña nueva." />
      <Button label={pending ? "Abriendo…" : "Continuar"} pending={pending} onPress={submit} />
      <FieldNote error={error} />
    </AuthFrame>
  );
}

/** /recuperar/nueva: with the session the link opened (or the person's own). */
export function NuevaScreen() {
  const open = useOpen();
  const back = useBack("/login");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [show, setShow] = useState(false);
  const { error, pending, submit } = useSubmit(async () => {
    if (password.length < MIN_PASSWORD_LENGTH) return `La contraseña debe tener al menos ${MIN_PASSWORD_LENGTH} caracteres.`;
    if (password !== confirm) return "Las contraseñas no coinciden.";
    const { auth } = supabase();
    if (!(await auth.getSession()).data.session) return "El enlace venció. Pide otro desde Iniciar sesión.";
    if ((await auth.updateUser({ password })).error) return "No pudimos guardar la contraseña. Pide otro enlace.";
    open("/", "replace");
    return null;
  });
  const field = { secureTextEntry: !show, autoCapitalize: "none", autoCorrect: false, autoComplete: "new-password", trailing: <PasswordToggle shown={show} onToggle={() => setShow((v) => !v)} /> } as const;
  return (
    <AuthFrame onBack={back}>
      <StepTitle title="Elige una contraseña" subtitle={`Mínimo ${MIN_PASSWORD_LENGTH} caracteres.`} />
      <Input label="Contraseña nueva" {...field} value={password} onChangeText={setPassword} invalid={error !== null} />
      <Input label="Repite la contraseña" {...field} value={confirm} onChangeText={setConfirm} error={error} />
      <Button label={pending ? "Guardando…" : "Guardar contraseña"} pending={pending} disabled={password === "" || confirm === ""} onPress={submit} />
    </AuthFrame>
  );
}
