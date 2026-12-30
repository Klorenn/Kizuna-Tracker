import { setStringAsync } from "expo-clipboard";
import * as FileSystem from "expo-file-system/legacy";
import * as Sharing from "expo-sharing";
import { useState } from "react";
import { Linking, View } from "react-native";
import { deviceMeta, formatPairingCode, WIDGET_DEVICE_CAP } from "@/domain/widget-code";
import { loadCheckinExportCsv } from "@/lib/checkin-export-data";
import { PUSH_STATUS_COPY } from "@/lib/push-status";
import type { WidgetDevice } from "@/lib/widget-devices";
import { actions } from "../api/actions";
import { useAction } from "../api/use-action";
import { supabase } from "../lib/supabase";
import { usePushPermission } from "../push/use-push-permission";
import { pushRegistrar } from "../push/wiring";
import { useTheme } from "../theme/ThemeProvider";
import { Button, FieldNote, ListRow, ListSection, Txt } from "../ui";

// without askOnce: opening Ajustes must not raise the system prompt
const registrar = { permission: () => pushRegistrar.permission(), enable: () => pushRegistrar.enable() };
const system = { openSettings: () => void Linking.openSettings() };

/** The notification permission of this phone, and the way to turn it on. */
export function PushSection() {
  const { state, enable, openSettings } = usePushPermission(registrar, system);
  const [busy, setBusy] = useState(false);
  const copy = state === "unknown" ? null : PUSH_STATUS_COPY[state === "granted" ? "on" : state === "ask" ? "off" : "blocked"];
  const turnOn = async () => {
    setBusy(true);
    await enable().catch(() => undefined);
    setBusy(false);
  };
  return (
    <ListSection label="Notificaciones" footer={copy?.hint}>
      <ListRow
        icon="bell-ringing"
        label="Avisos en este dispositivo"
        hint={copy?.label ?? " "}
        trailing={state === "ask" ? <Button small label={busy ? "Activando…" : "Activar"} disabled={busy} onPress={() => void turnOn()} /> : state === "blocked" ? <Button small variant="secondary" label="Abrir ajustes" onPress={openSettings} /> : null}
      />
    </ListSection>
  );
}

/** A one-time code (5 minutes) that also opens the widget's own setup screen; it is shown to paste by hand too. */
export function WidgetConnectRow({ devices }: { devices: WidgetDevice[] }) {
  const { colors, radius } = useTheme();
  const [code, setCode] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const { run, pending, error } = useAction();
  const full = devices.length >= WIDGET_DEVICE_CAP;
  const connect = () => {
    setCopied(false);
    void run(() => actions.perfil.createWidgetCode(), {
      refresh: false,
      success: (r) => {
        setCode(r.code);
        void Linking.openURL(`kizuna://widget/pair?code=${encodeURIComponent(r.code)}`).catch(() => undefined);
      },
    });
  };
  return (
    <>
      <ListRow icon="device-mobile" label="Tus hábitos de hoy en la pantalla de inicio" hint="Requiere la app de Android versión 1.0.1 o posterior." />
      <View style={{ gap: 12, paddingHorizontal: 16, paddingBottom: 12 }}>
        <Button label="Conectar widget" pending={pending} disabled={full} onPress={connect} />
        {full ? <Txt v="small" color="muted">{`Ya tienes ${WIDGET_DEVICE_CAP} dispositivos conectados. Desconecta uno para conectar otro.`}</Txt> : null}
        <FieldNote error={error} />
        {code ? (
          <View style={{ gap: 8, padding: 12, borderRadius: radius.md, backgroundColor: colors.field }}>
            <Txt v="mono" center selectable accessibilityLabel={`Código de emparejamiento: ${formatPairingCode(code)}`} style={{ fontSize: 28, lineHeight: 36, letterSpacing: 3 }}>{formatPairingCode(code)}</Txt>
            <Txt v="small" color="muted" center>Vence en 5 minutos y sirve una sola vez.</Txt>
            <Button variant="secondary" label={copied ? "Código copiado" : "Copiar código"} onPress={() => void setStringAsync(formatPairingCode(code)).then(setCopied, () => setCopied(false))} />
            <Txt v="small" color="muted">Si la app no se abrió sola: agrega el widget de Kizuna a tu pantalla de inicio, tócalo y pega este código.</Txt>
          </View>
        ) : null}
      </View>
    </>
  );
}

export function WidgetDeviceRow({ device }: { device: WidgetDevice }) {
  const { run, pending, error } = useAction();
  return (
    <>
      <ListRow
        label={device.label}
        hint={deviceMeta(device.createdAt, device.lastUsedAt, new Date())}
        trailing={<Button small variant="ghost" label="Desconectar" accessibilityLabel={`Desconectar ${device.label}`} disabled={pending} onPress={() => void run(() => actions.perfil.revokeWidgetDevice(device.id))} />}
      />
      {error ? <View style={{ paddingHorizontal: 16, paddingBottom: 12 }}><FieldNote error="No pudimos completar la acción. Inténtalo de nuevo." /></View> : null}
    </>
  );
}

/** The web's own CSV, written on the phone (its route reads the session from a cookie) and handed to the share sheet. */
export function ExportRow({ userId }: { userId: string }) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const share = async () => {
    setBusy(true);
    setFailed(false);
    try {
      const uri = `${FileSystem.cacheDirectory}kizuna-registros.csv`;
      await FileSystem.writeAsStringAsync(uri, await loadCheckinExportCsv(supabase(), userId), { encoding: FileSystem.EncodingType.UTF8 });
      await Sharing.shareAsync(uri, { mimeType: "text/csv", dialogTitle: "Exportar registros de Kizuna" });
    } catch {
      setFailed(true);
    }
    setBusy(false);
  };
  return (
    <>
      <ListRow icon="download-simple" label="Exportar mis datos (CSV)" hint={busy ? "Preparando el archivo…" : "Tus registros de hábitos: fecha, hábito y hora. Sin fotos."} disabled={busy} onPress={() => void share()} />
      {failed ? <View style={{ paddingHorizontal: 16, paddingBottom: 12 }}><FieldNote error="No pudimos exportar tus registros. Inténtalo de nuevo." /></View> : null}
    </>
  );
}
