import { useState } from "react";
import { actions } from "../api/actions";
import { useAction } from "../api/use-action";
import { useLogout } from "../auth/use-logout";
import { syncHoy } from "../hoy/engine";
import { readOutbox } from "../hoy/store";
import { flushSettings, settingsWaiting } from "../offline/settings";
import { Button, ConfirmSheet, Input, ListRow, Sheet, Txt } from "../ui";

const unsent = (userId: string) => (readOutbox(userId)?.ops.length ?? 0) > 0 || settingsWaiting(userId) > 0;

/** Asks once. What Hoy still has to send goes first; if some of it cannot, leaving means losing it, so that is asked too. */
export function SignOutRow({ userId }: { userId: string }) {
  const logout = useLogout();
  const [step, setStep] = useState<"leave" | "discard">("leave");
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const discard = step === "discard";
  const confirm = async () => {
    setBusy(true);
    if (!discard && unsent(userId)) {
      await Promise.all([syncHoy(userId), flushSettings(userId)]);
      if (unsent(userId)) {
        setStep("discard");
        return setBusy(false);
      }
    }
    await logout();
    setBusy(false);
  };
  return (
    <>
      <ListRow icon="sign-out" label={busy ? "Cerrando sesión…" : "Cerrar sesión"} hint="Este dispositivo deja de recibir avisos" disabled={busy} onPress={() => { setStep("leave"); setOpen(true); }} />
      <ConfirmSheet
        open={open}
        title={discard ? "Hay cambios sin enviar" : "¿Cerrar sesión?"}
        body={discard ? "No pudimos enviar todo lo que guardaste en este teléfono. Si sales ahora, esos cambios se pierden." : "En este teléfono dejan de llegar las notificaciones de hábitos. Puedes entrar de nuevo cuando quieras."}
        confirm={discard ? "Salir y descartar" : "Cerrar sesión"}
        danger={discard}
        onConfirm={confirm}
        onClose={() => !busy && setOpen(false)}
      />
    </>
  );
}

/** The person confirms by typing their @usuario; then this phone forgets the account too. */
export function DeleteAccountRow({ username }: { username: string }) {
  const logout = useLogout();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [leaving, setLeaving] = useState(false);
  const { run, pending, error } = useAction();
  const matches = typed.trim().replace(/^@/, "").toLowerCase() === username.toLowerCase();
  const remove = () => void run(() => actions.perfil.deleteAccount(typed), { refresh: false, success: () => { setLeaving(true); void logout(); } });
  return (
    <>
      <ListRow tone="danger" icon="trash" label="Borrar cuenta" hint="Para siempre, no se puede deshacer" chevron onPress={() => setOpen(true)} />
      <Sheet open={open} title="Borrar cuenta" onClose={() => setOpen(false)}>
        <Txt>Se borran tus fotos y datos, y no podrás volver a entrar. Tus amigos conservan el historial de deudas como &quot;Cuenta eliminada&quot;. Tus retos se cancelan; los periodos ya terminados se siguen cobrando.</Txt>
        <Input label={`Para confirmar, escribe @${username}`} value={typed} autoCapitalize="none" autoCorrect={false} onChangeText={setTyped} error={error} />
        <Button variant="danger" label="Borrar mi cuenta" pending={pending || leaving} disabled={!matches} onPress={remove} />
      </Sheet>
    </>
  );
}
