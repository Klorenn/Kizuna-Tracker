"use client";

import { ArrowDown, ArrowUp, Plus, Warning, X } from "@phosphor-icons/react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { deleteRoutine, saveRoutine } from "@/app/(app)/registros/routine-actions";
import { Button } from "@/components/ui/Button";
import { IconButton } from "@/components/ui/IconButton";
import { Input } from "@/components/ui/Input";
import { Sheet } from "@/components/ui/Sheet";
import {
  archivedNote,
  dropArchived,
  editRoutineDraft,
  MAX_ROUTINES,
  ROUTINE_NAME_MAX,
  type Routine,
  type RoutineDraft,
} from "@/domain/routines";
import { ExercisePicker, type ExerciseOption } from "./ExercisePicker";
import { routineCountLabel } from "./RoutinePicker";

type Editing = { id: string | null; draft: RoutineDraft; note?: string | null };

/** Lists the user's routines and edits them in a sheet (name, exercises, order, delete). */
export function RoutineManager({ routines, exercises }: { routines: Routine[]; exercises: ExerciseOption[] }) {
  const router = useRouter();
  const [options, setOptions] = useState(exercises);
  const [editing, setEditing] = useState<Editing | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const atLimit = routines.length >= MAX_ROUTINES;
  const activeIds = new Set(options.filter((o) => !o.archived).map((o) => o.id));
  const nameOf = (id: string) => options.find((o) => o.id === id)?.name ?? "Ejercicio";

  function openRoutine(r: Routine) {
    const { ids, dropped } = dropArchived(r.exerciseIds, activeIds);
    setEditing({ id: r.id, draft: { name: r.name, exerciseIds: ids }, note: archivedNote(dropped) });
  }

  function close() {
    setEditing(null);
    setPickerOpen(false);
    setConfirmDelete(false);
    setError(null);
  }

  function dispatch(action: Parameters<typeof editRoutineDraft>[1]) {
    setEditing((e) => (e ? { ...e, draft: editRoutineDraft(e.draft, action) } : e));
  }

  function save() {
    if (!editing) return;
    setError(null);
    start(async () => {
      const r = await saveRoutine({ id: editing.id, name: editing.draft.name, exerciseIds: editing.draft.exerciseIds });
      if (!r.ok) return setError(r.error);
      close();
      router.refresh();
    });
  }

  function remove() {
    if (!editing?.id) return;
    const id = editing.id;
    setError(null);
    start(async () => {
      const r = await deleteRoutine(id);
      if (!r.ok) {
        setConfirmDelete(false);
        return setError(r.error);
      }
      close();
      router.refresh();
    });
  }

  const draft = editing?.draft;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-small text-muted">
          {routines.length}/{MAX_ROUTINES}
        </p>
        <Button
          className="w-auto"
          onClick={() => setEditing({ id: null, draft: { name: "", exerciseIds: [] } })}
          disabled={atLimit}
        >
          <Plus size={18} weight="light" aria-hidden />
          Nueva rutina
        </Button>
      </div>
      {atLimit ? <p className="text-small text-muted">Puedes tener hasta {MAX_ROUTINES} rutinas.</p> : null}

      {routines.length === 0 ? (
        <p className="text-body text-muted">Aún no tienes rutinas.</p>
      ) : (
        <ul className="flex flex-col">
          {routines.map((r) => (
            <li key={r.id}>
              <button
                type="button"
                onClick={() => openRoutine(r)}
                className="flex min-h-11 w-full min-w-0 items-center gap-2 rounded-md py-2 text-left text-body text-ink hover:bg-field"
              >
                <span className="min-w-0 flex-1 truncate">{r.name}</span>
                <span className="shrink-0 text-small text-muted">{routineCountLabel(dropArchived(r.exerciseIds, activeIds).ids.length)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}

      <Sheet open={editing !== null && !pickerOpen && !confirmDelete} title={editing?.id ? "Editar rutina" : "Nueva rutina"} onClose={close}>
        {draft ? (
          <>
            <Input
              label="Nombre de la rutina"
              value={draft.name}
              maxLength={ROUTINE_NAME_MAX}
              placeholder="Pierna A"
              onChange={(e) => dispatch({ type: "rename", name: e.target.value })}
            />
            <ul className="flex flex-col">
              {draft.exerciseIds.map((id, i) => (
                <li key={id} className="flex items-center">
                  <span className="min-w-0 flex-1 truncate text-body text-ink">{nameOf(id)}</span>
                  <IconButton label={`Subir ${nameOf(id)}`} disabled={i === 0} onClick={() => dispatch({ type: "move", index: i, dir: -1 })}>
                    <ArrowUp size={20} weight="light" aria-hidden />
                  </IconButton>
                  <IconButton
                    label={`Bajar ${nameOf(id)}`}
                    disabled={i === draft.exerciseIds.length - 1}
                    onClick={() => dispatch({ type: "move", index: i, dir: 1 })}
                  >
                    <ArrowDown size={20} weight="light" aria-hidden />
                  </IconButton>
                  <IconButton label={`Quitar ${nameOf(id)}`} onClick={() => dispatch({ type: "remove", index: i })}>
                    <X size={20} weight="light" aria-hidden />
                  </IconButton>
                </li>
              ))}
            </ul>
            {editing?.note ? <p className="text-small text-muted">{editing.note}</p> : null}
            <Button variant="secondary" onClick={() => setPickerOpen(true)}>
              Agregar ejercicio
            </Button>
            {error ? (
              <p role="alert" className="flex items-start gap-[6px] text-small text-pretty text-ink">
                <Warning size={16} weight="light" className="mt-px shrink-0 text-alert" aria-hidden />
                {error}
              </p>
            ) : null}
            <Button onClick={save} disabled={pending}>
              Guardar
            </Button>
            {editing?.id ? (
              <Button variant="ghost" onClick={() => setConfirmDelete(true)} disabled={pending}>
                Borrar rutina
              </Button>
            ) : null}
          </>
        ) : null}
      </Sheet>

      <ExercisePicker
        open={pickerOpen}
        exercises={options}
        usedIds={draft?.exerciseIds ?? []}
        onClose={() => setPickerOpen(false)}
        onPick={(ex) => {
          dispatch({ type: "add", id: ex.id });
          setPickerOpen(false);
        }}
        onCreated={(ex) => {
          setOptions((o) => [...o, ex]);
          dispatch({ type: "add", id: ex.id });
          setPickerOpen(false);
        }}
        onRenamed={(id, name) => setOptions((o) => o.map((x) => (x.id === id ? { ...x, name } : x)))}
        onArchived={(id) => setOptions((o) => o.map((x) => (x.id === id ? { ...x, archived: true } : x)))}
      />

      <Sheet open={confirmDelete} title="¿Borrar esta rutina? Tus entrenamientos pasados no se borran." onClose={() => setConfirmDelete(false)}>
        <div className="grid grid-cols-2 gap-2">
          <Button variant="secondary" onClick={() => setConfirmDelete(false)} disabled={pending}>
            Cancelar
          </Button>
          <Button onClick={remove} disabled={pending}>
            Borrar
          </Button>
        </div>
      </Sheet>
    </div>
  );
}
