import { useState } from "react";
import { View } from "react-native";
import type { GroupEditFields } from "@/components/groups/detail/group-view";
import { FINE_RETO_COPY, prepareCommitment, prepareEdit } from "@/components/groups/detail/reto-form";
import { toHabitColor } from "@/domain/habit-colors";
import { validateReto } from "@/domain/groups";
import { GROUP_LIMITS, type GroupBoardRow, type GroupCommitment, type GroupReto } from "@/lib/groups-contract";
import { ColorPicker } from "../habits/ColorPicker";
import { Button, FieldNote, Input, Txt } from "../ui";
import { Stepper, ToggleRow } from "./parts";
import { IconField, RetoFields } from "./RetoFields";

type Form<T> = { initial: T; pending: boolean; error: string | null; onSubmit: (v: T) => void };

export function EditGroupForm({ initial, pending, error, onSubmit }: Form<GroupEditFields>) {
  const [f, setF] = useState(initial);
  const [local, setLocal] = useState<string | null>(null);
  const set = (p: Partial<GroupEditFields>) => setF((v) => ({ ...v, ...p }));
  const submit = () => {
    const r = prepareEdit({ ...f, color: toHabitColor(f.color) });
    setLocal(r.ok ? null : r.error);
    if (r.ok) onSubmit(r.fields);
  };
  return (
    <>
      <Input label="Nombre del grupo" value={f.name} onChangeText={(name) => set({ name })} maxLength={GROUP_LIMITS.nameMax * 2} autoComplete="off" editable={!pending} />
      <Input label="Descripción (opcional)" value={f.description} onChangeText={(description) => set({ description })} autoComplete="off" editable={!pending} />
      <IconField label="Ícono del grupo" value={f.icon} onChange={(icon) => set({ icon })} />
      <ColorPicker value={toHabitColor(f.color)} onChange={(color) => set({ color })} />
      <FieldNote error={local ?? error} />
      <Button label="Guardar" pending={pending} onPress={submit} />
    </>
  );
}

/** For a group without retos of its own (before they existed): its one commitment. */
export function CommitmentForm({ initial, pending, error, onSubmit }: Form<GroupCommitment>) {
  const [c, setC] = useState(initial);
  const [local, setLocal] = useState<string | null>(null);
  const set = (p: Partial<GroupCommitment>) => setC((v) => ({ ...v, ...p }));
  const submit = () => {
    const r = prepareCommitment(c);
    setLocal(r.ok ? null : r.error);
    if (r.ok) onSubmit(r.commitment);
  };
  return (
    <>
      <Txt color="muted">Se aplica desde el próximo lunes. Hasta entonces sigue valiendo el compromiso actual.</Txt>
      <Input label="Compromiso" value={c.name} onChangeText={(name) => set({ name })} maxLength={GROUP_LIMITS.commitmentMax * 2} autoComplete="off" editable={!pending} />
      <IconField label="Ícono del reto" value={c.icon} onChange={(icon) => set({ icon })} />
      <Stepper label="Veces por semana" value={c.targetPerWeek} min={GROUP_LIMITS.targetMin} max={GROUP_LIMITS.targetMax} format={(n) => (n === 7 ? "todos los días" : String(n))} disabled={pending} onChange={(targetPerWeek) => set({ targetPerWeek })} />
      <ToggleRow label="Pedir foto como prueba" checked={c.requiresPhoto} disabled={pending} onChange={(requiresPhoto) => set({ requiresPhoto })} />
      <FieldNote error={local ?? error} />
      <Button label="Cambiar compromiso" pending={pending} onPress={submit} />
    </>
  );
}

/** A new reto, or a change of one (its kind stays, and it starts next Monday). */
export function RetoForm({ initial, pending, error, change = false, fineActive, onSubmit }: Form<GroupReto> & { change?: boolean; fineActive: boolean }) {
  const [reto, setReto] = useState(initial);
  const [local, setLocal] = useState<string | null>(null);
  const submit = () => {
    const r = validateReto(reto);
    setLocal(r.ok ? null : r.error);
    if (r.ok) onSubmit(r.reto);
  };
  return (
    <>
      {change ? <Txt color="muted">Se aplica desde el próximo lunes.</Txt> : null}
      {fineActive ? <Txt>{FINE_RETO_COPY}</Txt> : null}
      <RetoFields reto={reto} onChange={setReto} lockKind={change} disabled={pending} />
      <FieldNote error={local ?? error} />
      <Button label={change ? "Cambiar reto" : "Añadir reto"} pending={pending} onPress={submit} />
    </>
  );
}

const roleLabel = (m: GroupBoardRow) => (m.role === "admin" ? "Quitar administrador" : "Hacer administrador");

export function AdminsBody({ members, pending, error, onToggle }: { members: GroupBoardRow[] | null; pending: boolean; error: string | null; onToggle: (m: GroupBoardRow) => void }) {
  if (!members) return <Txt>No pudimos cargar a los miembros. Vuelve a entrar al grupo.</Txt>;
  return (
    <>
      <Txt v="small" color="muted">Un grupo puede tener hasta 3 administradores.</Txt>
      <FieldNote error={error} />
      {members.length === 0 ? <Txt>Cuando entre alguien más, puedes hacerlo administrador.</Txt> : null}
      {members.map((m) => (
        <View key={m.userId} style={{ gap: 8 }}>
          <Txt v="bodyMedium">{m.displayName}</Txt>
          <Button variant="secondary" label={roleLabel(m)} accessibilityLabel={`${roleLabel(m)}: ${m.displayName}`} disabled={pending} onPress={() => onToggle(m)} />
        </View>
      ))}
    </>
  );
}

export function MemberMenu({ member, pending, error, onToggle, onRemove }: { member: GroupBoardRow; pending: boolean; error: string | null; onToggle: () => void; onRemove: () => void }) {
  return (
    <>
      <FieldNote error={error} />
      <Button variant="secondary" label={roleLabel(member)} pending={pending} onPress={onToggle} />
      <Button variant="danger" label="Sacar del grupo" disabled={pending} onPress={onRemove} />
    </>
  );
}
