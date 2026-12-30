import { useState } from "react";
import { Linking, View } from "react-native";
import { parseTripLink, tripLinkLabel } from "@/domain/trips";
import { actions } from "../api/actions";
import { useAction } from "../api/use-action";
import { useOpen } from "../nav/open-path";
import { Button, Checkbox, FieldNote, Input, Sheet, TextButton, Txt } from "../ui";

/** "Nuevo viaje": a name and at least two of the person's own outings. */
export function CreateTrip({ outings }: { outings: { id: string; placeName: string }[] }) {
  const open = useOpen();
  const [shown, setShown] = useState(false);
  const [name, setName] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const { run, pending, error } = useAction();
  if (outings.length < 2) return null;
  const submit = () =>
    run(() => actions.mapa.createTrip({ name, outingIds: picked }), {
      success: ({ id }) => {
        setShown(false);
        setName("");
        setPicked([]);
        open(`/mapa/viajes/${id}`);
      },
    });
  return (
    <>
      <Button small label="Nuevo viaje" onPress={() => setShown(true)} />
      <Sheet
        open={shown}
        title="Nuevo viaje"
        onClose={() => setShown(false)}
        footer={
          <>
            <FieldNote error={error} />
            <Button label="Guardar" pending={pending} disabled={picked.length < 2 || !name.trim()} onPress={() => void submit()} />
          </>
        }
      >
        <Input label="Nombre" value={name} onChangeText={setName} maxLength={60} />
        <View>
          <Txt v="small">Paradas</Txt>
          {outings.map((o) => (
            <Checkbox key={o.id} label={o.placeName} checked={picked.includes(o.id)} onChange={(on) => setPicked((now) => (on ? [...now, o.id] : now.filter((id) => id !== o.id)))} />
          ))}
        </View>
      </Sheet>
    </>
  );
}

/** The trip's link (Drive or any https one); its owner can change it or leave it empty to remove it. */
export function TripLink({ tripId, link, canEdit }: { tripId: string; link: string | null; canEdit: boolean }) {
  const [value, setValue] = useState(link ?? "");
  const { run, pending, error, setError } = useAction();
  if (!link && !canEdit) return null;
  const submit = () => {
    const parsed = parseTripLink(value);
    if (!parsed.ok) return setError(parsed.error);
    void run(() => actions.mapa.setTripLink(tripId, parsed.link));
  };
  return (
    <View style={{ gap: 12 }}>
      {link ? <TextButton label={tripLinkLabel(link)} onPress={() => void Linking.openURL(link).catch(() => undefined)} /> : null}
      {canEdit ? (
        <>
          <Input label="Link" value={value} onChangeText={setValue} keyboardType="url" autoCapitalize="none" autoCorrect={false} autoComplete="off" placeholder="https://drive.google.com/…" />
          <Txt v="small" color="muted">Un link de Drive, o el que uses para este viaje. Si lo dejas vacío, se quita.</Txt>
          <FieldNote error={error} />
          <Button label="Guardar" pending={pending} onPress={submit} />
        </>
      ) : null}
    </View>
  );
}
