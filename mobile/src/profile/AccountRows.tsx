import { setStringAsync } from "expo-clipboard";
import { useState } from "react";
import { View } from "react-native";
import { avatarUrl } from "@/lib/avatar";
import type { ViewerProfile } from "@/lib/viewer";
import { actions } from "../api/actions";
import { useAction } from "../api/use-action";
import { PhosphorIcon } from "../icons/svg";
import { useSetting } from "../offline/use-setting";
import { useTheme } from "../theme/ThemeProvider";
import { Avatar, Button, ConfirmSheet, FieldNote, Input, ListRow, Sheet, Txt, useToast } from "../ui";
import { AvatarPicker } from "./AvatarPicker";
import { useAvatarUpload } from "./use-avatar-upload";

export function NameRow({ profile }: { profile: ViewerProfile }) {
  const { firstName, lastName } = profile;
  const [open, setOpen] = useState(false);
  const [first, setFirst] = useState(firstName);
  const [last, setLast] = useState(lastName);
  const { run, pending, error, setError } = useSetting();
  const show = () => { setFirst(firstName); setLast(lastName); setError(null); setOpen(true); };
  const save = () => {
    if (!first.trim()) return setError("Escribe tu nombre (hasta 40 letras).");
    if (!last.trim()) return setError("Escribe tu apellido (hasta 40 letras).");
    void run({ kind: "name", firstName: first.trim(), lastName: last.trim() }, { success: () => setOpen(false) });
  };
  return (
    <>
      <ListRow icon="user" label="Nombre" value={`${firstName} ${lastName}`} chevron onPress={show} />
      <Sheet open={open} title="Nombre" onClose={() => setOpen(false)}>
        <Input label="Nombre" value={first} maxLength={40} autoCapitalize="words" onChangeText={setFirst} />
        <Input label="Apellido" value={last} maxLength={40} autoCapitalize="words" onChangeText={setLast} />
        <FieldNote error={error} />
        <Button label="Guardar" pending={pending} disabled={first.trim() === firstName && last.trim() === lastName} onPress={save} />
      </Sheet>
    </>
  );
}

export function HandleRow({ username }: { username: string }) {
  const { colors } = useTheme();
  const toast = useToast();
  const copy = async () => toast((await setStringAsync(`@${username}`).catch(() => false)) ? "Usuario copiado" : "No pudimos copiar tu usuario");
  return <ListRow icon="at" label="Usuario" value={`@${username}`} mono trailing={<PhosphorIcon name="copy" size={18} color={colors.muted} />} accessibilityLabel={`Usuario @${username}. Copiar`} onPress={() => void copy()} />;
}

/** Choosing a cat saves only the preset: an uploaded photo stays, and keeps priority, until "Quitar foto". */
export function PhotoRow({ profile }: { profile: ViewerProfile }) {
  const [sheet, setSheet] = useState(false);
  const [large, setLarge] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [picked, setPicked] = useState<number | null>(null); // shown while the preset is being saved
  const save = useSetting();
  const remove = useAction();
  const toast = useToast();
  const photo = useAvatarUpload(() => { setPicked(null); setSheet(false); });
  const src = avatarUrl(profile.avatarPath, profile.avatarUpdatedAt);
  const preset = picked ?? profile.avatarPreset;
  const face = { name: `${profile.firstName} ${profile.lastName}`, src, preset };
  const busy = save.pending || remove.pending || photo.busy;

  const close = () => { setLarge(false); setSheet(false); setPicked(null); save.setError(null); };
  const choose = async (n: number) => {
    if (n === preset) return;
    const previous = picked;
    setPicked(n);
    if (!(await save.run({ kind: "avatar", preset: n }, { toast: "Avatar actualizado" }))) setPicked(previous);
  };
  const stillPhoto = src ? <Txt v="small" color="muted">Tu foto sigue visible. Toca &apos;Quitar foto&apos; para mostrar el gatito.</Txt> : null;

  return (
    <>
      <ListRow icon="camera" label="Foto de perfil" hint={photo.busy ? "Subiendo foto…" : "Aparece en tu perfil"} trailing={<Avatar {...face} size="S" zoom={false} />} chevron onPress={() => setSheet(true)} />
      <Sheet open={sheet} title="Foto de perfil" onClose={close}>
        <View style={{ alignItems: "center" }}><Avatar {...face} size="L" zoom={false} /></View>
        <Button variant="secondary" icon="camera" label={photo.busy ? "Subiendo foto…" : "Subir foto"} disabled={busy} onPress={photo.pick} />
        <View style={{ gap: 8 }}>
          <Txt v="section" color="muted">O elige un avatar</Txt>
          <AvatarPicker layout="grid" value={preset} onChange={(n) => void choose(n)} disabled={busy} />
          {stillPhoto}
          <Button variant="secondary" label="Ver avatares en grande" disabled={busy} onPress={() => setLarge(true)} />
        </View>
        <FieldNote error={save.error ?? photo.error} />
        {src ? <Button variant="ghost" label="Quitar foto" disabled={busy} onPress={() => setRemoving(true)} /> : null}
      </Sheet>
      <Sheet open={large} title="Elige tu avatar" onClose={() => setLarge(false)} footer={<Button label="Listo" disabled={save.pending} onPress={() => setLarge(false)} />}>
        <View style={{ alignItems: "center", gap: 8 }}>
          <Avatar {...face} size="XL" zoom={false} />
          <Txt v="small" color="muted" center>Tócalo para verlo en tu perfil. Puedes cambiarlo cuando quieras.</Txt>
        </View>
        <AvatarPicker layout="gridLarge" label="Elige tu avatar en grande" value={preset} onChange={(n) => void choose(n)} disabled={busy} />
        {stillPhoto}
        <FieldNote error={save.error} />
      </Sheet>
      <ConfirmSheet
        open={removing}
        title="¿Quitar tu foto?"
        body="Se borra la foto que subiste y vuelve a verse tu gatito."
        confirm="Quitar foto"
        danger={false}
        error={remove.error}
        onConfirm={() => remove.run(() => actions.avatar.removeAvatar(), { success: () => { setRemoving(false); toast("Foto quitada"); } })}
        onClose={() => setRemoving(false)}
      />
      {photo.ui}
    </>
  );
}
