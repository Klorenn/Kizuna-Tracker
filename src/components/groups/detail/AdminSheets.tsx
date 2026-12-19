"use client";

/**
 * The bodies of the sheets of the group detail (invite link, edit group, change commitment,
 * confirmations, member menu). Each one is presentational: it receives its state and callbacks, so
 * every state renders the same on the server and in tests. `MembersList` owns the Sheet around them
 * and the actions behind them.
 */
import { Check, Minus, Plus } from "@phosphor-icons/react";
import { useState, type FormEvent } from "react";
import { ColorPicker } from "@/components/ColorPicker";
import { IconPicker } from "@/components/IconPicker";
import { QuantityFields } from "@/components/logs/QuantityFields";
import { formatInviteCode, validateReto } from "@/domain/groups";
import { Button } from "@/components/ui/Button";
import { IconButton } from "@/components/ui/IconButton";
import { Input } from "@/components/ui/Input";
import { Toggle } from "@/components/ui/Toggle";
import { toHabitColor } from "@/domain/habit-colors";
import { GROUP_LIMITS, type GroupBoardRow, type GroupCommitment, type GroupReto, type GroupVisibility } from "@/lib/groups-contract";
import { Stepper } from "../create/Stepper";
import { toGroupIcon } from "../list/format";
import {
  iconKeyOf,
  validateCommitment,
  validateEdit,
  type CopyOutcome,
  type GroupEditFields,
} from "./group-logic";
import { ErrorLine, Mono } from "./parts";

export const FINE_RETO_COPY =
  "La multa ahora pide todos los retos. Puedes dejar la multa desde el próximo lunes.";

const MARCA: GroupReto = { kind: "marca", name: "", icon: "target", targetPerWeek: 3, requiresPhoto: false, approvalsNeeded: 1 };
const CANTIDAD_Q = { unit: "times" as const, label: null, target: 1, step: 1, display: "base" as const, glassMl: 250 };

function asMarca(reto: GroupReto): Extract<GroupReto, { kind: "marca" }> {
  return reto.kind === "marca" ? reto : { kind: "marca", name: reto.name, icon: reto.icon, targetPerWeek: 3, requiresPhoto: false, approvalsNeeded: 1 };
}

function asCantidad(reto: GroupReto): Extract<GroupReto, { kind: "cantidad" }> {
  return reto.kind === "cantidad" ? reto : { kind: "cantidad", name: reto.name, icon: reto.icon, quantity: CANTIDAD_Q };
}

export function prepareReto(r: GroupReto): { ok: true; reto: GroupReto } | { ok: false; error: string } {
  return validateReto(r);
}

/* --------------------------------- invitation --------------------------------- */

export type InviteState = { status: "pending" } | { status: "ready"; url: string; code: string } | { status: "error"; error: string };

export function InviteView({
  state,
  copy,
  copied = "link",
  onRetry,
  onCopy,
}: {
  state: InviteState;
  copy: CopyOutcome | "idle";
  /** What the last copy was, for the button that says "copiado". */
  copied?: "link" | "code";
  onRetry: () => void;
  onCopy: (text: string, what: "link" | "code") => void;
}) {
  if (state.status === "pending")
    return (
      <p role="status" aria-busy="true" className="py-6 text-center text-small text-muted">
        Creando enlace…
      </p>
    );
  if (state.status === "error")
    return (
      <div className="flex flex-col gap-3">
        <ErrorLine>{state.error}</ErrorLine>
        <Button variant="secondary" onClick={onRetry}>
          Reintentar
        </Button>
      </div>
    );
  return (
    <div className="flex flex-col gap-3">
      <p className="text-body text-muted">
        Cualquiera con este enlace puede unirse al grupo mientras haya lugar. Vence en <Mono>7</Mono> días.
      </p>
      <Input
        label="Enlace de invitación"
        name="invite-url"
        value={state.url}
        readOnly
        onFocus={(e) => e.currentTarget.select()}
        className="font-mono"
      />
      <Button onClick={() => onCopy(state.url, "link")} aria-live="polite">
        {copy === "copied" && copied === "link" ? (
          <>
            <Check size={20} weight="light" aria-hidden />
            Enlace copiado
          </>
        ) : (
          "Copiar enlace"
        )}
      </Button>
      <p className="text-body text-muted">O comparte el código: se escribe en «Tengo un enlace».</p>
      <Input
        label="Código de invitación"
        name="invite-code"
        value={formatInviteCode(state.code)}
        readOnly
        onFocus={(e) => e.currentTarget.select()}
        className="font-mono"
      />
      <Button variant="secondary" onClick={() => onCopy(formatInviteCode(state.code), "code")} aria-live="polite">
        {copy === "copied" && copied === "code" ? (
          <>
            <Check size={20} weight="light" aria-hidden />
            Código copiado
          </>
        ) : (
          "Copiar código"
        )}
      </Button>
      {copy === "unavailable" ? (
        <ErrorLine>No pudimos copiar el enlace. Selecciónalo y cópialo a mano.</ErrorLine>
      ) : null}
    </div>
  );
}

/* ----------------------------------- edit group ----------------------------------- */

export function prepareEdit(f: GroupEditFields): { ok: true; fields: GroupEditFields } | { ok: false; error: string } {
  const error = validateEdit(f);
  return error ? { ok: false, error } : { ok: true, fields: { ...f, name: f.name.trim(), description: f.description.trim() } };
}

export function EditGroupForm({
  initial,
  pending,
  error,
  onSubmit,
}: {
  initial: GroupEditFields;
  pending: boolean;
  error: string | null;
  onSubmit: (fields: GroupEditFields) => void;
}) {
  const [name, setName] = useState(initial.name);
  const [description, setDescription] = useState(initial.description);
  const [icon, setIcon] = useState(iconKeyOf(initial.icon));
  const [color, setColor] = useState(toHabitColor(initial.color));
  const [local, setLocal] = useState<string | null>(null);

  function submit(e: FormEvent) {
    e.preventDefault();
    if (pending) return;
    const r = prepareEdit({ name, description, icon, color });
    setLocal(r.ok ? null : r.error);
    if (r.ok) onSubmit(r.fields);
  }

  const shown = local ?? error;
  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      <Input
        label="Nombre del grupo"
        name="group-name"
        value={name}
        onChange={(e) => setName(e.target.value)}
        maxLength={GROUP_LIMITS.nameMax * 2}
        disabled={pending}
        autoComplete="off"
      />
      <Input
        label="Descripción (opcional)"
        name="group-description"
        value={description}
        onChange={(e) => setDescription(e.target.value)}
        disabled={pending}
        autoComplete="off"
      />
      <IconPicker value={icon} onChange={setIcon} />
      <ColorPicker value={color} onChange={setColor} />
      {shown ? <ErrorLine>{shown}</ErrorLine> : null}
      <Button type="submit" disabled={pending}>
        {pending ? "Guardando…" : "Guardar"}
      </Button>
    </form>
  );
}

export function VisibilitySwitch({
  visibility,
  pending,
  error,
  onChange,
}: {
  visibility: GroupVisibility;
  pending: boolean;
  error: string | null;
  onChange: (visibility: GroupVisibility) => void;
}) {
  return (
    <div className="flex flex-col gap-2">
      <p className="text-small text-ink">Quién puede encontrarlo</p>
      <div className="flex gap-2" role="group" aria-label="Quién puede encontrarlo">
        <Button
          type="button"
          variant={visibility === "private" ? "primary" : "secondary"}
          aria-pressed={visibility === "private"}
          disabled={pending}
          onClick={() => {
            if (visibility !== "private") onChange("private");
          }}
        >
          Privado
        </Button>
        <Button
          type="button"
          variant={visibility === "public" ? "primary" : "secondary"}
          aria-pressed={visibility === "public"}
          disabled={pending}
          onClick={() => {
            if (visibility !== "public") onChange("public");
          }}
        >
          Público
        </Button>
      </div>
      <p className="text-small text-muted">
        {visibility === "public"
          ? "Aparece en Explorar grupos. Quien no se unió ve el nombre, los retos y cuántos miembros hay."
          : "Solo se entra con un enlace de invitación."}
      </p>
      {error ? <ErrorLine>{error}</ErrorLine> : null}
    </div>
  );
}

/* --------------------------------- change commitment --------------------------------- */

export const stepTarget = (n: number, delta: number): number =>
  Math.min(GROUP_LIMITS.targetMax, Math.max(GROUP_LIMITS.targetMin, n + delta));

export function prepareCommitment(
  c: GroupCommitment,
): { ok: true; commitment: GroupCommitment } | { ok: false; error: string } {
  const error = validateCommitment(c);
  return error ? { ok: false, error } : { ok: true, commitment: { ...c, name: c.name.trim() } };
}

export function CommitmentForm({
  initial,
  pending,
  error,
  onSubmit,
}: {
  initial: GroupCommitment;
  pending: boolean;
  error: string | null;
  onSubmit: (commitment: GroupCommitment) => void;
}) {
  const [name, setName] = useState(initial.name);
  const [icon, setIcon] = useState(iconKeyOf(initial.icon));
  const [target, setTarget] = useState(initial.targetPerWeek);
  const [photo, setPhoto] = useState(initial.requiresPhoto);
  const [local, setLocal] = useState<string | null>(null);

  function submit(e: FormEvent) {
    e.preventDefault();
    if (pending) return;
    const r = prepareCommitment({ name, icon, targetPerWeek: target, requiresPhoto: photo });
    setLocal(r.ok ? null : r.error);
    if (r.ok) onSubmit(r.commitment);
  }

  const shown = local ?? error;
  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      <p className="text-body text-muted">
        Se aplica desde el próximo lunes. Hasta entonces sigue valiendo el compromiso actual.
      </p>
      <Input
        label="Compromiso"
        name="commitment-name"
        value={name}
        onChange={(e) => setName(e.target.value)}
        maxLength={GROUP_LIMITS.commitmentMax * 2}
        disabled={pending}
        autoComplete="off"
      />
      <IconPicker value={icon} onChange={setIcon} />
      <div role="group" aria-label="Veces por semana" className="flex items-center gap-3">
        <span className="min-w-0 flex-1 text-small text-ink">Veces por semana</span>
        <IconButton
          label="Una vez menos por semana"
          disabled={pending || target <= GROUP_LIMITS.targetMin}
          onClick={() => setTarget((n) => stepTarget(n, -1))}
          className="disabled:opacity-40"
        >
          <Minus size={20} weight="light" aria-hidden />
        </IconButton>
        <output className="w-24 text-center text-body text-ink">
          {target === 7 ? "todos los días" : <Mono>{target}</Mono>}
        </output>
        <IconButton
          label="Una vez más por semana"
          disabled={pending || target >= GROUP_LIMITS.targetMax}
          onClick={() => setTarget((n) => stepTarget(n, 1))}
          className="disabled:opacity-40"
        >
          <Plus size={20} weight="light" aria-hidden />
        </IconButton>
      </div>
      <div className="flex items-center gap-3">
        <span id="commitment-photo" className="min-w-0 flex-1 text-body text-ink">
          Pedir foto como prueba
        </span>
        <Toggle checked={photo} onChange={setPhoto} label="Pedir foto como prueba" describedBy="commitment-photo" disabled={pending} touch />
      </div>
      {shown ? <ErrorLine>{shown}</ErrorLine> : null}
      <Button type="submit" disabled={pending}>
        {pending ? "Guardando…" : "Cambiar compromiso"}
      </Button>
    </form>
  );
}

/* --------------------------------- add / change reto --------------------------------- */

export function RetoForm({
  initial,
  pending,
  error,
  lockKind = false,
  fineActive = false,
  fromMonday = false,
  submitLabel,
  onSubmit,
}: {
  initial: GroupReto;
  pending: boolean;
  error: string | null;
  lockKind?: boolean;
  fineActive?: boolean;
  fromMonday?: boolean;
  submitLabel: string;
  onSubmit: (reto: GroupReto) => void;
}) {
  const [reto, setReto] = useState<GroupReto>(initial);
  const [local, setLocal] = useState<string | null>(null);
  const marca = reto.kind === "marca" ? reto : null;
  const cantidad = reto.kind === "cantidad" ? reto : null;

  function submit(e: FormEvent) {
    e.preventDefault();
    if (pending) return;
    const r = prepareReto(reto);
    setLocal(r.ok ? null : r.error);
    if (r.ok) onSubmit(r.reto);
  }

  const shown = local ?? error;
  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      {fromMonday ? <p className="text-body text-muted">Se aplica desde el próximo lunes.</p> : null}
      {fineActive ? <p className="text-body text-ink">{FINE_RETO_COPY}</p> : null}
      {lockKind ? null : (
        <div className="flex flex-col gap-2">
          <p className="text-small text-ink">Tipo de reto</p>
          <div className="flex gap-2" role="group" aria-label="Tipo de reto">
            <Button type="button" variant={reto.kind === "marca" ? "primary" : "secondary"} onClick={() => setReto(asMarca(reto))}>
              Marca
            </Button>
            <Button type="button" variant={reto.kind === "cantidad" ? "primary" : "secondary"} onClick={() => setReto(asCantidad(reto))}>
              Cantidad
            </Button>
          </div>
        </div>
      )}
      <Input
        label="Reto"
        name="reto-name"
        value={reto.name}
        onChange={(e) => setReto({ ...reto, name: e.target.value })}
        maxLength={GROUP_LIMITS.commitmentMax * 2}
        disabled={pending}
        autoComplete="off"
      />
      <div role="group" aria-label="Ícono del reto" className="flex flex-col gap-2">
        <p className="text-small text-ink">Ícono del reto</p>
        <IconPicker value={toGroupIcon(reto.icon)} onChange={(icon) => setReto({ ...reto, icon })} />
      </div>
      {marca ? (
        <>
          <Stepper
            label="Veces por semana"
            value={marca.targetPerWeek}
            min={GROUP_LIMITS.targetMin}
            max={GROUP_LIMITS.targetMax}
            onChange={(targetPerWeek) => setReto({ ...marca, targetPerWeek })}
          />
          <div className="flex items-center gap-3">
            <span id="reto-photo" className="min-w-0 flex-1 text-body text-ink">
              Pedir foto como prueba
            </span>
            <Toggle
              checked={marca.requiresPhoto}
              onChange={(requiresPhoto) =>
                setReto({ ...marca, requiresPhoto, approvalsNeeded: requiresPhoto ? (marca.approvalsNeeded ?? 1) : marca.approvalsNeeded })
              }
              label="Pedir foto como prueba"
              describedBy="reto-photo"
              disabled={pending}
              touch
            />
          </div>
          {marca.requiresPhoto ? (
            <Stepper
              label="Aprobaciones necesarias"
              value={marca.approvalsNeeded ?? 1}
              min={1}
              max={10}
              onChange={(approvalsNeeded) => setReto({ ...marca, approvalsNeeded })}
            />
          ) : null}
        </>
      ) : null}
      {cantidad ? (
        <QuantityFields
          value={cantidad.quantity}
          onChange={(quantity) => setReto({ ...cantidad, quantity })}
          lockedReason={null}
        />
      ) : null}
      {shown ? <ErrorLine>{shown}</ErrorLine> : null}
      <Button type="submit" disabled={pending}>
        {pending ? "Guardando…" : submitLabel}
      </Button>
    </form>
  );
}

export function RetoPickBody({
  retos,
  onPick,
}: {
  retos: { id: string; name: string }[];
  onPick: (id: string) => void;
}) {
  return (
    <div className="flex flex-col gap-2">
      {retos.map((r) => (
        <Button key={r.id} variant="secondary" onClick={() => onPick(r.id)}>
          {r.name}
        </Button>
      ))}
    </div>
  );
}

/* ----------------------------------- confirmations ----------------------------------- */

const DANGER = "border-alert! text-alert-text! hover:bg-alert-soft!";

export function ConfirmBody({
  message,
  confirmLabel,
  pendingLabel = "Un momento…",
  pending,
  error,
  onConfirm,
  onCancel,
}: {
  message: string;
  confirmLabel: string;
  pendingLabel?: string;
  pending: boolean;
  error: string | null;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <div className="flex flex-col gap-4">
      <p className="text-body text-pretty text-ink">{message}</p>
      {error ? <ErrorLine>{error}</ErrorLine> : null}
      <div className="flex flex-col gap-2">
        <Button variant="secondary" className={DANGER} disabled={pending} onClick={onConfirm}>
          {pending ? pendingLabel : confirmLabel}
        </Button>
        <Button variant="ghost" disabled={pending} onClick={onCancel}>
          Cancelar
        </Button>
      </div>
    </div>
  );
}

/* ------------------------------------ member menu ------------------------------------ */

export function MemberMenuBody({
  member,
  step,
  pending,
  error,
  onToggleAdmin,
  onAskRemove,
  onConfirmRemove,
  onBack,
}: {
  member: Pick<GroupBoardRow, "displayName" | "role">;
  step: "menu" | "confirm";
  pending: boolean;
  error: string | null;
  onToggleAdmin: () => void;
  onAskRemove: () => void;
  onConfirmRemove: () => void;
  onBack: () => void;
}) {
  if (step === "confirm")
    return (
      <ConfirmBody
        message={`¿Sacar a ${member.displayName} del grupo? Su hábito sigue siendo suyo.`}
        confirmLabel="Sacar del grupo"
        pendingLabel="Sacando…"
        pending={pending}
        error={error}
        onConfirm={onConfirmRemove}
        onCancel={onBack}
      />
    );
  return (
    <div className="flex flex-col gap-2">
      {error ? <ErrorLine>{error}</ErrorLine> : null}
      <Button variant="secondary" disabled={pending} onClick={onToggleAdmin}>
        {pending ? "Un momento…" : member.role === "admin" ? "Quitar administrador" : "Hacer administrador"}
      </Button>
      <Button variant="secondary" className={DANGER} disabled={pending} onClick={onAskRemove}>
        Sacar del grupo
      </Button>
    </div>
  );
}

/** Other members of the group, each with promote or demote. The caller is not in the list. */
export function AdminsBody({
  members,
  pending,
  error,
  onToggle,
}: {
  /** `null` when the members read failed. */
  members: GroupBoardRow[] | null;
  pending: boolean;
  error: string | null;
  onToggle: (member: GroupBoardRow) => void;
}) {
  if (!members) {
    return <p className="text-body text-ink">No pudimos cargar a los miembros. Vuelve a entrar al grupo.</p>;
  }
  return (
    <div className="flex flex-col gap-3">
      <p className="text-small text-muted">Un grupo puede tener hasta 3 administradores.</p>
      {error ? <ErrorLine>{error}</ErrorLine> : null}
      {members.length === 0 ? (
        <p className="text-body text-ink">Cuando entre alguien más, puedes hacerlo administrador.</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {members.map((m) => (
            <li key={m.userId} className="flex flex-col gap-2">
              <p className="text-body font-medium text-ink">{m.displayName}</p>
              <Button variant="secondary" disabled={pending} onClick={() => onToggle(m)}>
                {m.role === "admin" ? "Quitar administrador" : "Hacer administrador"}
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
