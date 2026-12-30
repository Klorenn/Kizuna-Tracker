import { View } from "react-native";
import { asCantidad, asMarca } from "@/components/groups/detail/reto-form";
import { toGroupIcon } from "@/components/groups/list/format";
import { GROUP_LIMITS, type GroupReto, type GroupVisibility } from "@/lib/groups-contract";
import { IconPicker } from "../habits/IconPicker";
import { QuantityFields } from "../habits/QuantityFields";
import { Button, FieldNote, Input, Txt } from "../ui";
import { Stepper, ToggleRow } from "./parts";

/** Two buttons, one chosen ("Privado" / "Público", "Marca" / "Cantidad"). */
export function Two<T extends string>({ label, options, value, onChange, disabled }: { label: string; options: readonly [readonly [T, string], readonly [T, string]]; value: T; onChange: (v: T) => void; disabled?: boolean }) {
  return (
    <View style={{ gap: 8 }}>
      <Txt v="small">{label}</Txt>
      <View style={{ flexDirection: "row", gap: 8 }}>
        {options.map(([v, text]) => (
          <Button key={v} label={text} variant={v === value ? "primary" : "secondary"} disabled={disabled} accessibilityState={{ selected: v === value, disabled }} style={{ flex: 1 }} onPress={() => (v === value ? undefined : onChange(v))} />
        ))}
      </View>
    </View>
  );
}

export function VisibilityChoice({ value, onChange, disabled }: { value: GroupVisibility; onChange: (v: GroupVisibility) => void; disabled?: boolean }) {
  return (
    <View style={{ gap: 8 }}>
      <Two label="Quién puede encontrarlo" options={[["private", "Privado"], ["public", "Público"]]} value={value} onChange={onChange} disabled={disabled} />
      <Txt v="small" color="muted">
        {value === "public" ? "Aparece en Explorar grupos. Quien no se unió ve el nombre, los retos y cuántos miembros hay." : "Solo se entra con un enlace de invitación."}
      </Txt>
    </View>
  );
}

export function IconField({ label, value, onChange }: { label: string; value: string; onChange: (icon: string) => void }) {
  return (
    <View style={{ gap: 8 }}>
      <Txt v="small">{label}</Txt>
      <IconPicker value={toGroupIcon(value)} onChange={onChange} />
    </View>
  );
}

type Errors = { commitment?: string; target?: string; quantity?: string };

/** The fields of a reto: kind, name, icon and its goal. For a new group, a new reto and a change (`lockKind`). */
export function RetoFields({ reto, onChange, lockKind = false, errors = {}, helper, placeholder, disabled }: {
  reto: GroupReto; onChange: (r: GroupReto) => void; lockKind?: boolean; errors?: Errors; helper?: string; placeholder?: string; disabled?: boolean;
}) {
  return (
    <>
      {lockKind ? null : <Two label="Tipo de reto" options={[["marca", "Marca"], ["cantidad", "Cantidad"]]} value={reto.kind} onChange={(k) => onChange(k === "marca" ? asMarca(reto) : asCantidad(reto))} />}
      <Input label="Reto" autoComplete="off" placeholder={placeholder} value={reto.name} onChangeText={(name) => onChange({ ...reto, name })} maxLength={GROUP_LIMITS.commitmentMax * 2} error={errors.commitment} helper={errors.commitment ? undefined : helper} editable={!disabled} />
      <IconField label="Ícono del reto" value={reto.icon} onChange={(icon) => onChange({ ...reto, icon })} />
      {reto.kind === "marca" ? (
        <>
          <Stepper label="Veces por semana" value={reto.targetPerWeek} min={GROUP_LIMITS.targetMin} max={GROUP_LIMITS.targetMax} onChange={(targetPerWeek) => onChange({ ...reto, targetPerWeek })} />
          <FieldNote error={errors.target} />
          <ToggleRow label="Pedir foto como prueba" checked={reto.requiresPhoto} disabled={disabled} onChange={(requiresPhoto) => onChange({ ...reto, requiresPhoto, approvalsNeeded: requiresPhoto ? (reto.approvalsNeeded ?? 1) : reto.approvalsNeeded })} />
          {reto.requiresPhoto ? <Stepper label="Aprobaciones necesarias" value={reto.approvalsNeeded ?? 1} min={1} max={10} onChange={(approvalsNeeded) => onChange({ ...reto, approvalsNeeded })} /> : null}
        </>
      ) : (
        <>
          <QuantityFields value={reto.quantity} onChange={(quantity) => onChange({ ...reto, quantity })} />
          <FieldNote error={errors.quantity} />
        </>
      )}
    </>
  );
}
