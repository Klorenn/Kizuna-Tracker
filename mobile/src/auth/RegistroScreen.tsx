import { useEffect, useMemo, useRef, useState, type ComponentRef } from "react";
import { BackHandler, TextInput, View } from "react-native";
import { deviceTimeZone, localDate } from "@/domain/dates";
import { publicSettingsFrom, SIGNUPS_CLOSED_ERROR } from "@/lib/app-settings";
import { pickRandomPreset } from "@/lib/avatar-presets";
import { normalizeUsername, UNDERAGE_ERROR, validateSignup, validateSignupStep, type SignupInput, type SignupStep } from "@/lib/signup";
import { PhosphorIcon } from "../icons/svg";
import { supabase } from "../lib/supabase";
import { useOpen } from "../nav/open-path";
import { AvatarPicker } from "../profile/AvatarPicker";
import { FONT } from "../theme/fonts";
import { useTheme } from "../theme/ThemeProvider";
import { Avatar, Button, Card, Checkbox, Input, Screen, Txt, useBack } from "../ui";
import { CONNECTION_ERROR, guestRequest, openSession } from "./guest-api";
import { LegalNote } from "./legal";
import { AuthFrame, Hint, PasswordToggle, StepTitle } from "./parts";
import { markSignedUp } from "./pending";

type Availability = "idle" | "checking" | "available" | "taken" | "limited";
type Field = ComponentRef<typeof TextInput>;
type Birth = { d: string; m: string; y: string };

const COPY: Record<SignupStep, { title: string; subtitle: string }> = {
  1: { title: "¿Cómo te llamas?", subtitle: "Así te reconocerán tus amigos." },
  2: { title: "¿Cuándo naciste?", subtitle: "Kizuna es para mayores de 18." },
  3: { title: "Elige tu @usuario", subtitle: "Es tu nombre en los retos y en tu perfil." },
  4: { title: "Tu correo", subtitle: "Lo usarás para iniciar sesión." },
  5: { title: "Crea una contraseña", subtitle: "La usarás junto a tu correo o tu @usuario." },
};
const pad = (v: string) => (v === "" ? "" : v.padStart(2, "0"));

/** Three figures (día, mes, año): a full one moves on, a delete on an empty one moves back. */
function BirthSegments({ value, onChange, invalid, onDone }: { value: Birth; onChange: (patch: Partial<Birth>) => void; invalid: boolean; onDone: () => void }) {
  const { colors, radius } = useTheme();
  const refs = useRef<(Field | null)[]>([]);
  const segment = (key: keyof Birth, label: string, placeholder: string, i: number) => (
    <View style={{ width: key === "y" ? undefined : 90, flex: key === "y" ? 1 : undefined, gap: 4 }}>
      <Txt v="small" color="muted">{label}</Txt>
      <TextInput
        ref={(el) => void (refs.current[i] = el)}
        accessibilityLabel={label}
        autoFocus={i === 0}
        keyboardType="number-pad"
        maxLength={placeholder.length}
        placeholder={placeholder}
        placeholderTextColor={colors.muted}
        cursorColor={colors.accent}
        value={value[key]}
        onChangeText={(t) => {
          const digits = t.replace(/\D/g, "");
          onChange({ [key]: digits });
          if (digits.length === placeholder.length && i < 2) refs.current[i + 1]?.focus();
        }}
        onKeyPress={(e) => e.nativeEvent.key === "Backspace" && value[key] === "" && refs.current[i - 1]?.focus()}
        onBlur={() => key !== "y" && onChange({ [key]: pad(value[key]) })}
        onSubmitEditing={() => (i < 2 ? refs.current[i + 1]?.focus() : onDone())}
        style={{ height: 52, paddingHorizontal: 12, borderRadius: radius.md, borderWidth: 1, borderColor: invalid ? colors.alert : colors.outlineStrong, backgroundColor: colors.paper, color: colors.ink, fontFamily: FONT.monoMedium, fontSize: 20 }}
      />
    </View>
  );
  return (
    <View style={{ gap: 8 }}>
      <Txt v="small">Fecha de nacimiento</Txt>
      <View style={{ flexDirection: "row", gap: 8 }}>
        {segment("d", "Día", "DD", 0)}
        {segment("m", "Mes", "MM", 1)}
        {segment("y", "Año", "AAAA", 2)}
      </View>
    </View>
  );
}

/** The owner can close sign-ups; the server refuses too. An unread setting leaves the form open. */
function useSignupsOpen(): boolean {
  const [open, setOpen] = useState(true);
  useEffect(() => {
    supabase().rpc("get_app_settings").then(({ data, error }) => !error && setOpen(publicSettingsFrom(data).signupsOpen), () => undefined);
  }, []);
  return open;
}

export function RegistroScreen() {
  const open = useOpen();
  if (useSignupsOpen()) return <RegistroForm />;
  return (
    <Screen back="/bienvenida">
      <View style={{ flex: 1, justifyContent: "center", gap: 16 }}>
        <Txt v="heading" center accessibilityRole="header">{SIGNUPS_CLOSED_ERROR}</Txt>
        <Txt color="muted" center>Si ya tienes cuenta, puedes entrar con normalidad.</Txt>
        <Button label="Iniciar sesión" onPress={() => open("/login", "replace")} />
      </View>
    </Screen>
  );
}

function RegistroForm() {
  const { colors } = useTheme();
  const open = useOpen();
  const leave = useBack("/bienvenida");
  const [step, setStep] = useState<SignupStep>(1);
  const [pending, setPending] = useState(false);
  const [form, setForm] = useState({ firstName: "", lastName: "", username: "", email: "", password: "", passwordConfirm: "", acceptTerms: false });
  const [birth, setBirth] = useState<Birth>({ d: "", m: "", y: "" });
  const [showPw, setShowPw] = useState(false);
  const [availability, setAvailability] = useState<Availability>("idle");
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [avatarPreset, setAvatarPreset] = useState(() => pickRandomPreset());
  const today = useMemo(() => localDate(new Date(), deviceTimeZone()), []);
  const second = useRef<Field>(null);

  const birthDate = birth.d && birth.m && birth.y.length === 4 ? `${birth.y}-${pad(birth.m)}-${pad(birth.d)}` : "";
  const check = validateSignupStep(step, { ...form, birthDate, avatarPreset }, today);
  const username = normalizeUsername(form.username);
  const set = (patch: Partial<typeof form>) => {
    setSubmitError(null);
    setForm((f) => ({ ...f, ...patch }));
  };

  // is the handle free? asked 300 ms after the last key
  useEffect(() => {
    if (step !== 3) return;
    if (!validateSignupStep(3, { username }, today).ok) return setAvailability("idle");
    setAvailability("checking");
    let cancelled = false;
    const t = setTimeout(async () => {
      const r = await guestRequest<{ available: boolean; rateLimited?: boolean }>("signup", { username });
      if (cancelled) return;
      setAvailability(!r.ok || !r.value ? "idle" : r.value.rateLimited ? "limited" : r.value.available ? "available" : "taken");
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [step, username, today]);

  const canContinue = check.ok && (step !== 3 || availability === "available") && !pending;
  const back = () => (step === 1 ? leave() : setStep((step - 1) as SignupStep));
  const backRef = useRef(back);
  backRef.current = back;
  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      backRef.current();
      return true;
    });
    return () => sub.remove();
  }, []);

  async function next() {
    if (!canContinue) return;
    if (step < 5) return setStep((step + 1) as SignupStep);
    const input: SignupInput = { ...form, birthDate, timezone: deviceTimeZone(), avatarPreset };
    const valid = validateSignup(input, today);
    if (!valid.ok) return setSubmitError(valid.error);
    setPending(true);
    const r = await guestRequest<{ ok: boolean; error?: string }>("signup", { input });
    if (!r.ok) setSubmitError(r.error);
    else if (r.value) setSubmitError(r.value.error ?? CONNECTION_ERROR);
    else {
      markSignedUp(); // the (auth) layout then opens the invitation that brought them here, or /listo
      // the account exists even when its session could not be opened: they sign in by hand
      if (!r.session || !(await openSession(r.session).catch(() => false))) open("/login?notice=cuenta-lista", "replace");
    }
    setPending(false);
  }

  const birthError = step === 2 && birthDate !== "" && !check.ok ? check.error : null;
  const rules = [
    { ok: form.password.length >= 8, label: "Mínimo 8 caracteres" },
    { ok: /\p{L}/u.test(form.password), label: "Una letra" },
    { ok: /\d/.test(form.password), label: "Un número" },
  ];
  // flagged once the confirmation is as long as the password, not on every key
  const mismatch = form.passwordConfirm !== "" && form.passwordConfirm.length >= form.password.length && form.password !== form.passwordConfirm;
  const secret = { secureTextEntry: !showPw, autoCapitalize: "none", autoCorrect: false, autoComplete: "new-password", placeholder: "•••••••••", trailing: <PasswordToggle shown={showPw} onToggle={() => setShowPw((v) => !v)} /> } as const;
  const name = `${form.firstName.trim()} ${form.lastName.trim()}`;

  return (
    <AuthFrame onBack={back} step={step} footer={<Button label={step < 5 ? "Continuar" : pending ? "Creando…" : "Crear cuenta"} pending={pending} disabled={!canContinue} onPress={() => void next()} />}>
      <StepTitle {...COPY[step]} />
      {step === 1 ? (
        <>
          <Input label="Nombre" autoFocus autoComplete="given-name" autoCapitalize="words" returnKeyType="next" submitBehavior="submit" placeholder="Kizuna" maxLength={40} value={form.firstName} onChangeText={(firstName) => set({ firstName })} onSubmitEditing={() => second.current?.focus()} />
          <Input ref={second} label="Apellido" autoComplete="family-name" autoCapitalize="words" returnKeyType="next" placeholder="絆" maxLength={40} value={form.lastName} onChangeText={(lastName) => set({ lastName })} onSubmitEditing={() => void next()} />
        </>
      ) : null}
      {step === 2 ? (
        <>
          <BirthSegments value={birth} onChange={(patch) => setBirth((b) => ({ ...b, ...patch }))} invalid={birthError !== null} onDone={() => void next()} />
          {birthError ? <Hint tone="error">{birthError === UNDERAGE_ERROR ? "Debes tener 18 años o más." : birthError}</Hint> : null}
        </>
      ) : null}
      {step === 3 ? (
        <>
          <Input
            label="Usuario"
            prefix="@"
            autoFocus
            placeholder="kizuna"
            autoComplete="username-new"
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="next"
            maxLength={21}
            value={form.username}
            onChangeText={(t) => set({ username: t.replace(/\s/g, "").toLowerCase() })}
            onSubmitEditing={() => void next()}
            error={form.username !== "" && !check.ok ? check.error : availability === "limited" ? "Demasiadas consultas. Espera un momento e inténtalo de nuevo." : availability === "taken" ? `@${username} ya está en uso. Prueba @${username.slice(0, 18)}_1.` : null}
          />
          {availability === "checking" ? <Hint tone="muted">Revisando disponibilidad…</Hint> : null}
          {availability === "available" ? <Hint tone="ok">{`@${username} está disponible`}</Hint> : null}
          <View style={{ gap: 4 }}>
            <Txt v="small">Elige tu avatar</Txt>
            <AvatarPicker label="Elige tu avatar" value={avatarPreset} onChange={setAvatarPreset} />
          </View>
          {availability === "available" ? (
            <Card pad>
              <Txt v="section" color="muted">Así te verán tus amigos</Txt>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                <Avatar name={name} preset={avatarPreset} zoom={false} />
                <View style={{ flex: 1, gap: 2 }}>
                  <Txt v="bodyMedium" numberOfLines={1}>{name}</Txt>
                  <Txt v="small" color="muted" numberOfLines={1}>{`@${username}`}</Txt>
                </View>
              </View>
            </Card>
          ) : null}
        </>
      ) : null}
      {step === 4 ? (
        <Input label="Correo" autoFocus keyboardType="email-address" autoComplete="email" autoCapitalize="none" autoCorrect={false} returnKeyType="next" placeholder="kizuna@gmail.com" value={form.email} onChangeText={(email) => set({ email })} onSubmitEditing={() => void next()} error={form.email.includes("@") && form.email.includes(".") && !check.ok ? check.error : null} />
      ) : null}
      {step === 5 ? (
        <>
          <Input label="Contraseña" autoFocus {...secret} returnKeyType="next" submitBehavior="submit" value={form.password} onChangeText={(password) => set({ password })} onSubmitEditing={() => second.current?.focus()} />
          <Input ref={second} label="Confirmar contraseña" {...secret} returnKeyType="done" value={form.passwordConfirm} onChangeText={(passwordConfirm) => set({ passwordConfirm })} error={mismatch ? "Las contraseñas no coinciden." : null} />
          <View accessibilityLabel="Requisitos de la contraseña" style={{ gap: 8 }}>
            {rules.map((r) => (
              <View key={r.label} accessible accessibilityLabel={`${r.label}: ${r.ok ? "cumplido" : "pendiente"}`} style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <View style={{ width: 18, height: 18, alignItems: "center", justifyContent: "center", borderRadius: 9, borderWidth: 1, borderColor: r.ok ? colors.accent : colors.outlineStrong, backgroundColor: r.ok ? colors.accent : "transparent" }}>
                  {r.ok ? <PhosphorIcon name="check" size={12} weight="bold" color={colors.onAccent} /> : null}
                </View>
                <Txt v="small" color={r.ok ? "ink" : "muted"}>{r.label}</Txt>
              </View>
            ))}
          </View>
          <Checkbox label="Acepto los términos y la privacidad" checked={form.acceptTerms} onChange={(acceptTerms) => set({ acceptTerms })} />
          <LegalNote lead="Lee los" />
          {submitError ? <Hint tone="error">{submitError}</Hint> : null}
        </>
      ) : null}
    </AuthFrame>
  );
}
