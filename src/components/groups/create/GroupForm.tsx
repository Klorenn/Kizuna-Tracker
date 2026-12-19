"use client";

import { useId, useRef, useState, useTransition } from "react";
import { ColorPicker } from "@/components/ColorPicker";
import { IconPicker } from "@/components/IconPicker";
import { QuantityFields } from "@/components/logs/QuantityFields";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Toggle } from "@/components/ui/Toggle";
import { eligibleGroupHabits, eligibleOptsForReto, type GroupHabitCandidate } from "@/domain/group-habits";
import { DEFAULT_HABIT_COLOR, toHabitColor } from "@/domain/habit-colors";
import type { GroupReto, GroupVisibility } from "@/lib/groups-contract";
import { GROUP_LIMITS, type GroupActions, type GroupDraft } from "@/lib/groups-contract";
import { assertOnline } from "@/lib/offline-copy";
import { toGroupIcon } from "../list/format";
import { ErrorLine } from "../list/parts";
import { HabitChoice } from "./HabitChoice";
import { habitChoiceIfEligible, runCreate, validateGroupDraft, type GroupDraftErrors } from "./logic";
import { Stepper } from "./Stepper";

const MARCA: GroupReto = { kind: "marca", name: "", icon: "target", targetPerWeek: 3, requiresPhoto: false, approvalsNeeded: 1 };
const CANTIDAD_Q = { unit: "times" as const, label: null, target: 1, step: 1, display: "base" as const, glassMl: 250 };

function asMarca(reto: GroupDraft["reto"]): Extract<GroupReto, { kind: "marca" }> {
  return reto.kind === "marca" ? reto : { kind: "marca", name: reto.name, icon: reto.icon, targetPerWeek: 3, requiresPhoto: false, approvalsNeeded: 1 };
}

function asCantidad(reto: GroupDraft["reto"]): Extract<GroupReto, { kind: "cantidad" }> {
  return reto.kind === "cantidad" ? reto : { kind: "cantidad", name: reto.name, icon: reto.icon, quantity: CANTIDAD_Q };
}

/**
 * Props:
 *  - habits: eligible habit ids and names for the current reto (the form also receives the full candidate list)
 *  - actions: Pick<GroupActions, "create">
 *  - onCreated: (id: string) => void  called once with the new group's id
 * Client validation uses GROUP_LIMITS and shows the binding copy once the person tries to submit;
 * a server error is shown as returned. Every field keeps one reserved helper/error line.
 */
export function GroupFormBody({
  draft,
  habits,
  errors,
  serverError,
  busy,
  onChange,
  onSubmit,
}: {
  draft: GroupDraft;
  habits: { id: string; name: string }[];
  errors: GroupDraftErrors;
  serverError: string | null;
  busy: boolean;
  onChange: (draft: GroupDraft) => void;
  onSubmit: () => void;
}) {
  const uid = useId();
  const set = (patch: Partial<GroupDraft>) => onChange({ ...draft, ...patch });
  const setReto = (reto: GroupReto) => onChange({ ...draft, reto });
  const marca = draft.reto.kind === "marca" ? draft.reto : null;
  const cantidad = draft.reto.kind === "cantidad" ? draft.reto : null;
  const visibility: GroupVisibility = draft.visibility === "public" ? "public" : "private";
  return (
    <form
      noValidate
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (!busy) onSubmit();
      }}
    >
      <Input
        label="Nombre del grupo"
        name="group-name"
        autoComplete="off"
        value={draft.name}
        onChange={(e) => set({ name: e.target.value })}
        error={errors.name}
        helper={`Entre ${GROUP_LIMITS.nameMin} y ${GROUP_LIMITS.nameMax} letras.`}
      />
      <Input
        label="Descripción (opcional)"
        name="group-description"
        autoComplete="off"
        value={draft.description}
        onChange={(e) => set({ description: e.target.value })}
        error={errors.description}
        helper={`Hasta ${GROUP_LIMITS.descriptionMax} letras.`}
      />

      <div role="group" aria-labelledby={`${uid}-group-icon`} className="flex flex-col gap-2">
        <p id={`${uid}-group-icon`} className="text-small text-ink">Ícono del grupo</p>
        <IconPicker value={toGroupIcon(draft.icon)} onChange={(icon) => set({ icon })} />
      </div>
      <ColorPicker value={toHabitColor(draft.color || DEFAULT_HABIT_COLOR)} onChange={(color) => set({ color })} />

      <div className="flex flex-col gap-2">
        <p className="text-small text-ink">Quién puede encontrarlo</p>
        <div className="flex gap-2" role="group" aria-label="Quién puede encontrarlo">
          <Button type="button" variant={visibility === "private" ? "primary" : "secondary"} aria-pressed={visibility === "private"} onClick={() => set({ visibility: "private" })}>
            Privado
          </Button>
          <Button type="button" variant={visibility === "public" ? "primary" : "secondary"} aria-pressed={visibility === "public"} onClick={() => set({ visibility: "public" })}>
            Público
          </Button>
        </div>
        <p className="text-small text-muted">
          {visibility === "public"
            ? "Aparece en Explorar grupos. Quien no se unió ve el nombre, los retos y cuántos miembros hay."
            : "Solo se entra con un enlace de invitación."}
        </p>
      </div>

      <div className="flex flex-col gap-2">
        <p className="text-small text-ink">Tipo de reto</p>
        <div className="flex gap-2" role="group" aria-label="Tipo de reto">
          <Button type="button" variant={draft.reto.kind === "marca" ? "primary" : "secondary"} onClick={() => setReto(asMarca(draft.reto))}>
            Marca
          </Button>
          <Button type="button" variant={draft.reto.kind === "cantidad" ? "primary" : "secondary"} onClick={() => setReto(asCantidad(draft.reto))}>
            Cantidad
          </Button>
        </div>
      </div>

      <Input
        label="Reto"
        name="group-commitment"
        autoComplete="off"
        placeholder="Ir al gym"
        value={draft.reto.name}
        onChange={(e) => setReto({ ...draft.reto, name: e.target.value })}
        error={errors.commitment}
        helper={`Hasta ${GROUP_LIMITS.commitmentMax} letras.`}
      />
      <div role="group" aria-labelledby={`${uid}-commitment-icon`} className="flex flex-col gap-2">
        <p id={`${uid}-commitment-icon`} className="text-small text-ink">Ícono del reto</p>
        <IconPicker value={toGroupIcon(draft.reto.icon)} onChange={(icon) => setReto({ ...draft.reto, icon })} />
      </div>

      {marca ? (
        <>
          <div className="flex flex-col gap-2">
            <Stepper
              errorId={errors.target ? `${uid}-target-error` : undefined}
              label="Veces por semana"
              value={marca.targetPerWeek}
              min={GROUP_LIMITS.targetMin}
              max={GROUP_LIMITS.targetMax}
              onChange={(targetPerWeek) => setReto({ ...marca, targetPerWeek })}
            />
            {errors.target ? <ErrorLine id={`${uid}-target-error`} message={errors.target} /> : null}
          </div>
          <div className="flex items-center gap-3">
            <p id="group-photo-label" className="flex-1 text-body text-ink">
              Pedir foto como prueba
            </p>
            <Toggle
              touch
              checked={marca.requiresPhoto}
              onChange={(requiresPhoto) => setReto({ ...marca, requiresPhoto, approvalsNeeded: requiresPhoto ? (marca.approvalsNeeded ?? 1) : marca.approvalsNeeded })}
              label="Pedir foto como prueba"
            />
          </div>
          {marca.requiresPhoto ? (
            <div className="flex flex-col gap-2">
              <Stepper
                label="Aprobaciones necesarias"
                value={marca.approvalsNeeded ?? 1}
                min={1}
                max={10}
                onChange={(approvalsNeeded) => setReto({ ...marca, approvalsNeeded })}
              />
            </div>
          ) : null}
        </>
      ) : null}

      {cantidad ? (
        <div className="flex flex-col gap-2">
          <QuantityFields
            value={cantidad.quantity}
            onChange={(quantity) => setReto({ ...cantidad, quantity })}
          />
          {errors.quantity ? <ErrorLine message={errors.quantity} /> : null}
        </div>
      ) : null}

      <div className="flex flex-col gap-2">
        <p className="text-small text-ink">Tu hábito para este grupo</p>
        <HabitChoice
          errorId={errors.habit ? `${uid}-habit-error` : undefined}
          commitmentName={draft.reto.name}
          habits={habits}
          value={draft.habit}
          onChange={(habit) => set({ habit })}
        />
        {errors.habit ? <ErrorLine id={`${uid}-habit-error`} message={errors.habit} /> : null}
      </div>

      <div data-form-error className="min-h-10">
        {serverError ? <ErrorLine message={serverError} /> : null}
      </div>
      <Button type="submit" disabled={busy}>
        {busy ? "Creando…" : "Crear grupo"}
      </Button>
    </form>
  );
}

const EMPTY_DRAFT: GroupDraft = {
  name: "",
  icon: "target",
  color: DEFAULT_HABIT_COLOR,
  description: "",
  reto: MARCA,
  habit: { kind: "create" },
  visibility: "private",
};

export function GroupForm({
  habits,
  candidates,
  linkedIds = [],
  actions,
  onCreated,
}: {
  habits?: { id: string; name: string }[];
  candidates?: GroupHabitCandidate[];
  linkedIds?: string[];
  actions: Pick<GroupActions, "create">;
  onCreated: (id: string) => void;
}) {
  const [draft, setDraft] = useState<GroupDraft>(EMPTY_DRAFT);
  const [attempted, setAttempted] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [done, setDone] = useState(false);
  const busy = pending || done;
  const inflight = useRef(false);

  const errors = attempted ? validateGroupDraft(draft) : {};
  const eligibleFor = (reto: GroupDraft["reto"]) =>
    candidates
      ? eligibleGroupHabits(candidates, new Set(linkedIds), eligibleOptsForReto(reto))
      : (habits ?? []);
  const eligible = eligibleFor(draft.reto);
  const habit = habitChoiceIfEligible(draft.habit, eligible);
  const shown = habit === draft.habit ? draft : { ...draft, habit };

  function submit() {
    if (inflight.current) return;
    setAttempted(true);
    setServerError(null);
    if (!assertOnline(setServerError)) return;
    start(async () => {
      const r = await runCreate({
        guard: inflight,
        draft: shown,
        create: actions.create,
        onCreated: (id) => {
          setDone(true);
          onCreated(id);
        },
      });
      if (r && !r.ok && "error" in r) setServerError(r.error);
    });
  }

  return (
    <GroupFormBody
      draft={shown}
      habits={eligible}
      errors={attempted ? validateGroupDraft(shown) : errors}
      serverError={serverError}
      busy={busy}
      onChange={(next) => setDraft({ ...next, habit: habitChoiceIfEligible(next.habit, eligibleFor(next.reto)) })}
      onSubmit={submit}
    />
  );
}
