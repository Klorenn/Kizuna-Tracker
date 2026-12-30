import { useState } from "react";
import { Pressable, View } from "react-native";
import { cardioTitle, distanceText, EFFORTS, hmsParts, paceText, type CardioSheetMode } from "@/components/logs/cardio-fields";
import { CARDIO_KIND_LABEL, CARDIO_KINDS, parseDistance, parseHms, type CardioKind } from "@/domain/cardio";
import type { CardioInput } from "@/lib/cardio-copy";
import { cardioDistanceError, cardioTimeError, repeatedMessage } from "@/lib/cardio-form";
import { NEEDS_NET } from "../api/actions";
import { useSaved } from "../data/use-saved";
import { useTheme } from "../theme/ThemeProvider";
import { Button, Chip, ChipRow, FieldNote, Input, Sheet, Txt } from "../ui";
import { loadLastOutings } from "./data";
import { Cols, NumberInput, useHoldCelebrations } from "./parts";
import { QUEUED_COPY, useLogSave, type LogTarget } from "./use-log-save";

export type { CardioSheetMode };
type FormProps = { mode: CardioSheetMode; target: LogTarget; onFinished: () => void; /** after a save, with the toast text */ onSaved?: (message: string) => void };

/** "¿Cuánto trotaste hoy?": the title follows the chosen activity. Render it only while open. */
export function CardioSheet({ open, onClose, defaultKind = "run", ...form }: Omit<FormProps, "onFinished"> & { open: boolean; onClose: () => void; defaultKind?: CardioKind }) {
  const [kind, setKind] = useState<CardioKind>(form.mode.kind === "edit" ? form.mode.entry.kind : defaultKind);
  return (
    <Sheet open={open} title={cardioTitle(form.mode, kind)} onClose={onClose}>
      <CardioForm {...form} kind={kind} onKind={setKind} onFinished={onClose} />
    </Sheet>
  );
}

export function CardioForm({ mode, target, kind, onKind, onFinished, onSaved }: FormProps & { kind: CardioKind; onKind: (k: CardioKind) => void }) {
  const { colors } = useTheme();
  const save = useLogSave(target);
  const last = useSaved(["log-kit", "cardio"], loadLastOutings);
  const existing = mode.kind === "edit" ? mode.entry : null;
  const [distance, setDistance] = useState(existing ? distanceText(existing.distanceM, existing.kind) : "");
  const [[h, m, s], setHms] = useState<[string, string, string]>(existing ? hmsParts(existing.durationS) : ["", "", ""]);
  const [effort, setEffort] = useState<number | null>(existing?.effort ?? null);
  const [note, setNote] = useState(existing?.note ?? "");
  const [errors, setErrors] = useState<{ distance?: string | null; time?: string | null }>({});
  // what "Repetir el último" copied
  const [status, setStatus] = useState<string | null>(null);
  useHoldCelebrations(mode.kind === "checkin");

  const swim = kind === "swim";
  const distanceM = parseDistance(distance, kind);
  const durationS = parseHms(h, m, s);
  const clear = () => {
    setErrors({});
    save.setError(null);
  };

  function pickKind(next: CardioKind) {
    if (next === kind) return;
    // metres and kilometres do not convert silently: switching units clears the distance
    if ((next === "swim") !== swim) setDistance("");
    onKind(next);
    clear();
    setStatus(null);
  }

  function submit() {
    save.setError(null);
    if (distanceM === null || durationS === null) return setErrors({ distance: cardioDistanceError(distance, kind), time: cardioTimeError(h, m, s) });
    setErrors({});
    const entry: CardioInput = { kind, distanceM, durationS, effort, note: note.trim() || null };
    void save.run(mode.kind === "edit" ? { type: "cardio", entryId: mode.entryId, input: entry, was: mode.entry } : { type: "cardio-add", input: entry }, {
      check: mode.kind === "checkin",
      success: (queued) => {
        onFinished();
        onSaved?.(queued ? QUEUED_COPY : mode.kind === "edit" ? "Salida actualizada" : "Salida guardada");
      },
    });
  }

  function repeatLast() {
    clear();
    setStatus(null);
    if (!last.data) return save.setError(last.failed ? NEEDS_NET : "Buscando tu última salida. Inténtalo de nuevo.");
    const outing = last.data[target.habitId];
    if (!outing) return save.setError("Aún no tienes salidas para repetir.");
    onKind(outing.kind);
    setDistance(distanceText(outing.distanceM, outing.kind));
    setHms(hmsParts(outing.durationS));
    setEffort(outing.effort);
    setNote(outing.note ?? "");
    setStatus(repeatedMessage(outing));
  }

  return (
    <>
      <ChipRow>
        {CARDIO_KINDS.map((k) => <Chip key={k} label={CARDIO_KIND_LABEL[k]} selected={k === kind} onPress={() => pickKind(k)} />)}
      </ChipRow>
      <Input label="Distancia" mono keyboardType={swim ? "number-pad" : "decimal-pad"} autoComplete="off" value={distance} suffix={swim ? "m" : "km"} error={errors.distance} onChangeText={setDistance} />
      <View style={{ gap: 8 }}>
        <Cols>
          <NumberInput label="Horas" value={h} invalid={Boolean(errors.time)} onChangeText={(v) => setHms([v, m, s])} />
          <NumberInput label="Minutos" value={m} invalid={Boolean(errors.time)} onChangeText={(v) => setHms([h, v, s])} />
          <NumberInput label="Segundos" value={s} invalid={Boolean(errors.time)} onChangeText={(v) => setHms([h, m, v])} />
        </Cols>
        <FieldNote error={errors.time} />
      </View>
      <Txt v="mono">{paceText(kind, distanceM, durationS)}</Txt>
      <View style={{ gap: 8 }}>
        <Txt v="small">Esfuerzo (opcional)</Txt>
        <View accessibilityRole="radiogroup" accessibilityLabel="Esfuerzo (opcional)" style={{ flexDirection: "row", gap: 8 }}>
          {EFFORTS.map((n) => {
            const on = effort === n;
            return (
              <Pressable
                key={n}
                accessibilityRole="radio"
                accessibilityLabel={`Esfuerzo ${n} de 5`}
                accessibilityState={{ checked: on }}
                onPress={() => setEffort(on ? null : n)}
                style={{ width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", borderWidth: 1.5, borderColor: on ? colors.accent : "transparent", backgroundColor: on ? colors.accentSoft : colors.field }}
              >
                <Txt v="mono" color={on ? "accent" : "ink"}>{n}</Txt>
              </Pressable>
            );
          })}
        </View>
      </View>
      <Input label="Nota (opcional)" maxLength={60} autoComplete="off" value={note} onChangeText={setNote} />
      {mode.kind !== "edit" ? <Button label="Repetir el último" variant="secondary" disabled={save.pending} onPress={repeatLast} /> : null}
      {status ? <Txt v="small" color="muted" accessibilityLiveRegion="polite">{status}</Txt> : null}
      <FieldNote error={save.error} />
      <Button label="Guardar" pending={save.pending} onPress={submit} />
      {mode.kind === "checkin" ? (
        <Button label="Solo marcar" variant="secondary" disabled={save.pending} onPress={() => void save.run(null, { check: true, success: onFinished })} />
      ) : null}
    </>
  );
}
