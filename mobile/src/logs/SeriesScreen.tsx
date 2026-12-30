import { useState } from "react";
import { splitByStatus } from "@/app/(app)/libros/books-data";
import { mediaDeleteCopy } from "@/app/(app)/series/media-data";
import type { MediaView } from "@/app/(app)/series/media-views-data";
import { mediaNumbers } from "@/components/logs/watch-form";
import { MAX_MEDIA_TITLE, type MediaKind } from "@/domain/watch";
import { actions } from "../api/actions";
import { useSaved } from "../data/use-saved";
import { Button, ConfirmSheet, FieldNote, Input, Screen, Sheet, useToast } from "../ui";
import { loadMedia } from "./data";
import { FinishSheet, Library, shortDate, type LibraryRow } from "./Library";
import { KindSwitch, MediaNumberFields } from "./MediaPicker";
import { useLogAction } from "./use-log-action";

type Panel = { kind: "new" } | { kind: "edit" | "finish" | "delete"; item: MediaView };

/** Viendo / Terminadas, with add, edit (the kind never changes), finish, back to watching and delete. */
export function SeriesScreen() {
  const saved = useSaved(["series"], loadMedia);
  const toast = useToast();
  const remove = useLogAction();
  const [panel, setPanel] = useState<Panel | null>(null);
  const media = saved.data?.media ?? [];
  const { open, finished } = splitByStatus(media);
  const row = (m: MediaView, hint: string): LibraryRow => ({ id: m.id, title: m.title, hint, value: m.kind === "movie" ? "Película" : "Serie" });
  const close = () => setPanel(null);
  const done = (message: string) => {
    close();
    toast(message);
  };
  return (
    <Screen title="Series y películas" back saved={saved} fixed>
      <Library
        saved={saved}
        icon="television"
        newLabel="Nuevo título"
        blank={{ title: "Todavía no tienes títulos", body: "Agrega la serie o la película que estás viendo. Lo que viste se anota al completar tu hábito de series y películas." }}
        onNew={() => setPanel({ kind: "new" })}
        onOpen={(id) => setPanel({ kind: "edit", item: media.find((m) => m.id === id)! })}
        sections={[
          { label: "Viendo", empty: "No estás viendo ningún título.", rows: open.map((m) => row(m, m.summary)) },
          { label: "Terminadas", empty: "Aún no terminas ningún título.", rows: finished.map((m) => row(m, m.finishedOn ? `Terminada el ${shortDate(m.finishedOn)}` : "Terminada")) },
        ]}
      />
      {panel?.kind === "new" ? <MediaFormSheet onClose={close} onDone={done} /> : null}
      {panel?.kind === "edit" ? (
        <MediaFormSheet item={panel.item} onClose={close} onDone={done} onFinish={() => setPanel({ kind: "finish", item: panel.item })} onDelete={() => setPanel({ kind: "delete", item: panel.item })} />
      ) : null}
      {panel?.kind === "finish" ? (
        <FinishSheet heading="Marcar terminada" name={panel.item.title} dateLabel="La terminaste el" today={saved.data!.today} onSave={(date) => actions.visto.setMediaFinished(panel.item.id, date)} onClose={close} onDone={done} />
      ) : null}
      {panel?.kind === "delete" ? (
        <ConfirmSheet
          open
          title={`¿Borrar ${panel.item.title}?`}
          body={mediaDeleteCopy(panel.item.records, panel.item.episodes, panel.item.minutes)}
          confirm="Borrar"
          error={remove.error}
          onConfirm={() => remove.run(() => actions.visto.deleteMedia(panel.item.id), { success: () => done("Título borrado") })}
          onClose={close}
        />
      ) : null}
    </Screen>
  );
}

const text = (n: number | null | undefined) => (n ? String(n) : "");

function MediaFormSheet({ item, onClose, onDone, onFinish, onDelete }: { item?: MediaView; onClose: () => void; onDone: (message: string) => void; onFinish?: () => void; onDelete?: () => void }) {
  const [title, setTitle] = useState(item?.title ?? "");
  const [kind, setKind] = useState<MediaKind>(item?.kind ?? "series");
  const [numbers, setNumbers] = useState({ seasons: text(item?.totalSeasons), episodes: text(item?.totalEpisodes), runtime: text(item?.runtimeMin) });
  const save = useLogAction();

  function submit() {
    const n = mediaNumbers(kind, numbers);
    if ("error" in n) return save.setError(n.error);
    const input = { title, ...n.totals };
    void save.run<{ ok: true } | { ok: false; error: string }>(() => (item ? actions.visto.updateMedia(item.id, input) : actions.visto.createMedia({ ...input, kind })), {
      success: () => onDone(item ? "Título guardado" : "Título agregado"),
    });
  }

  return (
    <Sheet open title={item ? "Editar título" : "Nuevo título"} onClose={onClose}>
      <Input label="Título" value={title} maxLength={MAX_MEDIA_TITLE} onChangeText={setTitle} />
      {item ? null : <KindSwitch value={kind} onChange={setKind} />}
      <MediaNumberFields kind={kind} value={numbers} onChange={setNumbers} />
      <FieldNote error={save.error} />
      <Button label="Guardar" pending={save.pending} onPress={submit} />
      {item ? (
        <>
          {item.status === "watching" ? (
            <Button label="Marcar terminada" variant="secondary" disabled={save.pending} onPress={onFinish} />
          ) : (
            <Button label="Volver a Viendo" variant="secondary" disabled={save.pending} onPress={() => void save.run(() => actions.visto.setMediaFinished(item.id, null), { success: () => onDone("Volvió a Viendo") })} />
          )}
          <Button label="Borrar título" variant="ghost" disabled={save.pending} onPress={onDelete} />
        </>
      ) : null}
    </Sheet>
  );
}
