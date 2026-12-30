import { Linking } from "react-native";
import { Link } from "../auth/legal";
import { useOpen } from "../nav/open-path";
import { Button, Screen, TextButton, Txt } from "../ui";

/** The public page about deleting an account; here the person is already signed in, so its button goes straight to Ajustes. */
export function EliminarCuentaScreen() {
  const open = useOpen();
  return (
    <Screen title="Eliminar cuenta" back="/perfil/ajustes">
      <Txt color="muted">Puedes solicitar la eliminación permanente de tu cuenta de Kizuna desde la app o desde la web. Inicia sesión con la cuenta que quieres eliminar y abre <Txt v="bodyMedium">Perfil → Ajustes → Eliminar cuenta</Txt>.</Txt>
      <Txt color="muted">Si tienes Kizuna Plus, cancela primero la suscripción en Google Play. Eliminar la cuenta de Kizuna no cancela los cobros de Google Play.</Txt>
      <Txt color="muted">La solicitud elimina tus datos personales y tus fotos. El historial de deudas de retos compartidos puede conservarse para las otras personas y mostrarse asociado a una cuenta eliminada.</Txt>
      <Txt color="muted">Si no puedes iniciar sesión, escribe a <Link onPress={() => void Linking.openURL("mailto:paukohc@proton.me?subject=Eliminar%20mi%20cuenta%20de%20Kizuna").catch(() => undefined)}>paukohc@proton.me</Link> desde el correo asociado a tu cuenta. Indica que quieres eliminarla; no envíes tu contraseña.</Txt>
      <Button label="Abrir Ajustes" onPress={() => open("/perfil/ajustes")} />
      <TextButton label="Ver la política de privacidad" onPress={() => open("/legal/privacidad")} />
    </Screen>
  );
}
