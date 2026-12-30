import { useState } from "react";
import { View } from "react-native";
import type { PickerMedia } from "@/app/(app)/series/media-data";
import { mediaNumbers } from "@/components/logs/watch-form";
import { MAX_MEDIA_TITLE, type MediaKind } from "@/domain/watch";
import { actions } from "../api/actions";
import { useAction } from "../api/use-action";
import { Button, Chip, ChipRow, FieldNote, Input, Segmented, Txt } from "../ui";
import { chipTitle, Cols, Inset, NumberInput } from "./parts";

export type MediaNumbers = { seasons: string; episodes: string; runtime: string };

/** Serie / Película. */
export const KindSwitch = ({ value, onChange }: { value: MediaKind; onChange: (k: MediaKind) => void }) => (
  <Segmented<MediaKind> label="Tipo" value={value} onChange={onChange} options={[{ value: "series", label: "Serie" }, { value: "movie", label: "Película" }]} />
);

/** Seasons and episodes of a series, or the runtime of a movie. */
export function MediaNumberFields({ kind, value, onChange }: { kind: MediaKind; value: MediaNumbers; onChange: (v: MediaNumbers) => void }) {
  if (kind === "movie") return <NumberInput label="Duración en minutos (opcional)" value={value.runtime} onChangeText={(runtime) => onChange({ ...value, runtime })} />;
  return (
    <Cols>
      <NumberInput label="Temporadas (opcional)" value={value.seasons} onChangeText={(seasons) => onChange({ ...value, seasons })} />
      <NumberInput label="Episodios totales (opcional)" value={value.episodes} onChangeText={(episodes) => onChange({ ...value, episodes })} />
    </Cols>
  );
}

const EMPTY: MediaNumbers = { seasons: "", episodes: "", runtime: "" };

/** Chips of the titles you are watching (last used first) and "Nuevo título", which opens a small form. With no titles it starts open. */
export function MediaPicker({ media, value, onChange, onCreated }: { media: PickerMedia[]; value: string | null; onChange: (id: string) => void; onCreated: (item: PickerMedia) => void }) {
  const [adding, setAdding] = useState(media.length === 0);
  const [title, setTitle] = useState("");
  const [kind, setKind] = useState<MediaKind>("series");
  const [numbers, setNumbers] = useState(EMPTY);
  const create = useAction();

  function add() {
    const n = mediaNumbers(kind, numbers);
    if ("error" in n) return create.setError(n.error);
    void create.run(() => actions.visto.createMedia({ title, kind, ...n.totals }), {
      success: (r) => {
        onCreated({ id: r.id, title: title.trim(), kind, ...n.totals, hintSeason: null, hintEpisodeTo: null });
        setTitle("");
        setNumbers(EMPTY);
        setAdding(false);
      },
    });
  }

  return (
    <View style={{ gap: 8 }}>
      <Txt v="section" color="muted">Título</Txt>
      <ChipRow>
        {media.map((m) => <Chip key={m.id} label={chipTitle(m.title)} selected={m.id === value} onPress={() => onChange(m.id)} />)}
        <Chip label="Nuevo título" icon="plus" selected={adding} onPress={() => setAdding((a) => !a)} />
      </ChipRow>
      {adding ? (
        <Inset>
          <Input label="Título" value={title} maxLength={MAX_MEDIA_TITLE} placeholder="Dark" onChangeText={setTitle} />
          <KindSwitch value={kind} onChange={setKind} />
          <MediaNumberFields kind={kind} value={numbers} onChange={setNumbers} />
          <FieldNote error={create.error} />
          <Button label="Agregar título" variant="secondary" pending={create.pending} onPress={add} />
        </Inset>
      ) : null}
    </View>
  );
}
