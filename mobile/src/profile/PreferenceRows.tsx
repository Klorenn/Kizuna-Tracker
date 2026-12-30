import { useMemo, useState } from "react";
import { getAppIconName } from "expo-alternate-app-icons";
import { timezoneLock } from "@/lib/profile-view";
import type { ViewerProfile } from "@/lib/viewer";
import { actions } from "../api/actions";
import { useAction } from "../api/use-action";
import { AppIconPicker } from "../components/AppIconPicker";
import { PhosphorIcon } from "../icons/svg";
import { currentAppIcon } from "../lib/app-icons";
import { useOpen } from "../nav/open-path";
import { useTheme } from "../theme/ThemeProvider";
import { Button, FieldNote, Input, ListCard, ListRow, PickerField, Sheet, Txt } from "../ui";
import { ZONES } from "./zones.generated";

/** Kizuna Plus: the icon on the home screen. Render it only where the phone can change icons. */
export function AppIconRow({ hasPlus }: { hasPlus: boolean }) {
  const open = useOpen();
  const [sheet, setSheet] = useState(false);
  const name = () => { try { return currentAppIcon(getAppIconName()).label; } catch { return undefined; } };
  return (
    <>
      <ListRow icon="image" label="Ícono de la app" hint={hasPlus ? undefined : "Disponible con Kizuna Plus"} value={name()} chevron onPress={() => (hasPlus ? setSheet(true) : open("/premium"))} />
      <Sheet open={sheet} title="Ícono de la app" onClose={() => setSheet(false)}><AppIconPicker /></Sheet>
    </>
  );
}

export function ReminderTimeRow({ profile }: { profile: ViewerProfile }) {
  const saved = profile.reminderTime.slice(0, 5);
  const [open, setOpen] = useState(false);
  const [time, setTime] = useState(saved);
  const { run, pending, error, setError } = useAction();
  const show = () => { setTime(saved); setError(null); setOpen(true); };
  return (
    <>
      <ListRow icon="bell" label="Hora de recordatorio" hint="Si te queda algo pendiente" value={saved} mono chevron onPress={show} />
      <Sheet open={open} title="Hora de recordatorio" onClose={() => setOpen(false)}>
        <PickerField mode="time" label="Hora" value={time} onChange={setTime} />
        <FieldNote error={error} />
        <Button label="Guardar" pending={pending} disabled={time === saved} onPress={() => void run(() => actions.perfil.updateSettings({ firstName: profile.firstName, lastName: profile.lastName, reminderTime: time }), { success: () => setOpen(false) })} />
      </Sheet>
    </>
  );
}

const plain = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/_/g, " ").toLowerCase();
const SHOWN = 30;

/** Once every 7 days. The web's select is a search here: 418 zones do not fit a phone list. */
export function TimezoneRow({ profile }: { profile: ViewerProfile }) {
  const { colors } = useTheme();
  const { timezone } = profile;
  const lock = timezoneLock(profile.timezoneChangedAt, new Date(), timezone);
  const [open, setOpen] = useState(false);
  const [zone, setZone] = useState(timezone);
  const [query, setQuery] = useState("");
  const { run, pending, error, setError } = useAction();
  const found = useMemo(() => ZONES.filter((z) => z !== zone && plain(z).includes(plain(query.trim()))), [query, zone]);
  const show = () => { setZone(timezone); setQuery(""); setError(null); setOpen(true); };
  const row = (z: string) => <ListRow key={z} label={z.replace(/_/g, " ")} trailing={z === zone ? <PhosphorIcon name="check" color={colors.accent} /> : undefined} onPress={() => setZone(z)} />;
  return (
    <>
      <ListRow icon="globe" label="Zona horaria" hint={lock.locked ? `Podrás cambiarla el ${lock.label}` : "Una vez cada 7 días"} value={(timezone.split("/").pop() ?? timezone).replace(/_/g, " ")} chevron onPress={show} />
      <Sheet
        open={open}
        title="Zona horaria"
        onClose={() => setOpen(false)}
        footer={<><FieldNote error={error} /><Button label="Guardar" pending={pending} disabled={lock.locked || zone === timezone} onPress={() => void run(() => actions.perfil.setTimezone(zone), { success: () => setOpen(false) })} /></>}
      >
        <Txt v="small" color="muted">{lock.locked ? `Ya la cambiaste hace poco. Podrás cambiarla de nuevo el ${lock.label}.` : "Tus días se cuentan en esta zona. Puedes cambiarla una vez cada 7 días."}</Txt>
        {lock.locked ? null : <Input label="Buscar zona" placeholder="Santiago, Madrid, Bogota…" autoCorrect={false} value={query} onChangeText={setQuery} />}
        <ListCard>
          {row(zone)}
          {lock.locked ? null : found.slice(0, SHOWN).map(row)}
        </ListCard>
        {!lock.locked && found.length > SHOWN ? <Txt v="small" color="muted">Escribe tu ciudad para ver más zonas.</Txt> : null}
      </Sheet>
    </>
  );
}
