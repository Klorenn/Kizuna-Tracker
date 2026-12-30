import { useState } from "react";
import { View } from "react-native";
import type { PickerMedia } from "@/app/(app)/series/media-data";
import { stepEpisodes, watchEntry, watchRefusal, watchSuggestion, watchTitle, type WatchEntryValues, type WatchSheetMode } from "@/components/logs/watch-form";
import { formatDuration } from "@/domain/time";
import { actions } from "../api/actions";
import { useTheme } from "../theme/ThemeProvider";
import { Button, Checkbox, FieldNote, IconButton, Sheet, Txt } from "../ui";
import { MediaPicker } from "./MediaPicker";
import { Cols, DeleteInline, NumberInput, useHoldCelebrations } from "./parts";
import { useLogAction } from "./use-log-action";

export type { WatchEntryValues, WatchSheetMode };
type FormProps = { mode: WatchSheetMode; media: PickerMedia[]; onFinished: () => void; /** after a save or delete, with the toast text */ onSaved?: (message: string) => void };

/** "¿Qué viste hoy?". Render it only while open: the form starts from its props each time. */
export function WatchSheet({ open, onClose, ...form }: Omit<FormProps, "onFinished"> & { open: boolean; onClose: () => void }) {
  return (
    <Sheet open={open} title={watchTitle(form.mode)} onClose={onClose}>
      <WatchForm {...form} onFinished={onClose} />
    </Sheet>
  );
}

const text = (n: number | null | undefined) => (n ? String(n) : "");

export function WatchForm({ mode, media: initialMedia, onFinished, onSaved }: FormProps) {
  const { colors, radius } = useTheme();
  const save = useLogAction();
  const existing = mode.kind === "edit" ? mode.entry : null;
  const [media, setMedia] = useState(initialMedia);
  const [mediaId, setMediaId] = useState<string | null>(existing?.mediaId ?? initialMedia[0]?.id ?? null);
  const item = media.find((m) => m.id === mediaId) ?? null;
  const [episodes, setEpisodes] = useState(text(existing?.episodes) || "1");
  // null = untouched: the field shows the suggestion from the title's latest entry
  const [season, setSeason] = useState<string | null>(existing ? text(existing.season) : null);
  const [episodeTo, setEpisodeTo] = useState<string | null>(existing ? text(existing.episodeTo) : null);
  const [minutes, setMinutes] = useState(text(existing?.minutes));
  const [completed, setCompleted] = useState(existing?.completed ?? false);
  const [finished, setFinished] = useState(false);
  useHoldCelebrations(mode.kind === "checkin");

  const suggested = watchSuggestion(item, episodes);
  const seasonShown = season ?? suggested.season;
  const toShown = episodeTo ?? suggested.episodeTo;
  const finish = (message?: string) => () => {
    onFinished();
    if (message) onSaved?.(message);
  };

  function pick(id: string) {
    setMediaId(id);
    setSeason(null);
    setEpisodeTo(null);
    setMinutes("");
    setCompleted(false);
    setFinished(false);
    save.setError(null);
  }

  function submit() {
    const r = watchEntry(item, { episodes, season: seasonShown, episodeTo: toShown, minutes, completed, finished });
    if ("error" in r) return save.setError(r.error);
    void save.run(
      async () => {
        if (mode.kind === "edit") return actions.visto.saveWatch(mode.checkinId, r.entry);
        const res = await actions.visto.checkInWithWatch(mode.habitId, r.entry);
        return res.ok ? res : { ...res, error: watchRefusal(res) };
      },
      { success: finish("Registro guardado") },
    );
  }

  const step = (delta: 1 | -1) => (
    <View style={{ borderWidth: 1, borderColor: colors.outlineStrong, borderRadius: radius.md }}>
      <IconButton icon={delta > 0 ? "plus" : "minus"} label={delta > 0 ? "Un episodio más" : "Un episodio menos"} onPress={() => setEpisodes(stepEpisodes(episodes, delta))} />
    </View>
  );

  return (
    <>
      {mode.kind === "checkin" ? <Txt v="small" color="muted">Anota el título y lo que viste.</Txt> : null}
      <MediaPicker
        media={media}
        value={mediaId}
        onChange={pick}
        onCreated={(m) => {
          setMedia((list) => [m, ...list]);
          pick(m.id);
        }}
      />
      {item?.kind === "series" ? (
        <>
          <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 8 }}>
            {step(-1)}
            <View style={{ flex: 1 }}>
              <NumberInput label="Episodios vistos" value={episodes} onChangeText={setEpisodes} />
            </View>
            {step(1)}
          </View>
          <Cols>
            <NumberInput label="Temporada (opcional)" value={seasonShown} onChangeText={setSeason} />
            <NumberInput label="Hasta el episodio (opcional)" value={toShown} onChangeText={setEpisodeTo} />
          </Cols>
          <NumberInput label="Minutos (opcional)" value={minutes} onChangeText={setMinutes} />
          <Checkbox label="Terminé la serie" checked={finished} onChange={setFinished} />
        </>
      ) : null}
      {item?.kind === "movie" ? (
        <>
          <Checkbox
            label={<Txt>La vi completa{item.runtimeMin ? <Txt v="mono" color="muted">{` · ${formatDuration(item.runtimeMin)}`}</Txt> : null}</Txt>}
            accessibilityLabel="La vi completa"
            checked={completed}
            onChange={setCompleted}
          />
          {!completed ? <NumberInput label="Minutos vistos" value={minutes} onChangeText={setMinutes} /> : null}
        </>
      ) : null}
      <FieldNote error={save.error} />
      <Button label="Guardar" pending={save.pending} onPress={submit} />
      {mode.kind === "checkin" ? (
        <Button label="Solo marcar" variant="secondary" disabled={save.pending} onPress={() => void save.run(() => actions.visto.checkInWithWatch(mode.habitId, null), { success: finish() })} />
      ) : existing ? (
        <DeleteInline
          label="Borrar registro"
          text="Se borrará el registro de este día. Tu check-in no cambia."
          pending={save.pending}
          onConfirm={() => void save.run(() => actions.visto.deleteWatch(mode.checkinId), { success: finish("Registro borrado") })}
        />
      ) : null}
    </>
  );
}
