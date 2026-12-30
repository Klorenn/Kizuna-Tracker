import { useState } from "react";
import { MEASURE_LINK_TEXT, QUICK_TIMES, timeInputError, timeTitle, type TimeSheetMode } from "@/components/logs/time-input";
import { formatDuration, parseDuration } from "@/domain/time";
import { actions } from "../api/actions";
import { useOpen } from "../nav/open-path";
import { Button, Chip, ChipRow, FieldNote, Input, Sheet, Txt } from "../ui";
import { Cols, DeleteInline, Intro, NumberInput, useHoldCelebrations } from "./parts";
import { useLogAction } from "./use-log-action";

export type { TimeSheetMode };
type FormProps = { mode: TimeSheetMode; preset: string | null; onFinished: () => void; /** after a save or delete, with the toast text */ onSaved?: (message: string) => void };

/** "¿Cuánto rato?". Render it only while open: the form starts from its props each time. */
export function TimeSheet({ open, onClose, ...form }: Omit<FormProps, "onFinished"> & { open: boolean; onClose: () => void }) {
  return (
    <Sheet open={open} title={timeTitle(form.mode)} onClose={onClose}>
      <TimeForm {...form} onFinished={onClose} />
    </Sheet>
  );
}

export function TimeForm({ mode, preset, onFinished, onSaved }: FormProps) {
  const go = useOpen();
  const save = useLogAction();
  const existing = mode.kind === "edit" ? mode.entry : null;
  const [h, setH] = useState(existing ? String(Math.floor(existing.minutes / 60)) : "");
  const [m, setM] = useState(existing ? String(existing.minutes % 60) : "");
  const [topic, setTopic] = useState(existing?.topic ?? "");
  useHoldCelebrations(mode.kind === "checkin");
  const total = parseDuration(h, m);
  const finish = (message?: string) => () => {
    onFinished();
    if (message) onSaved?.(message);
  };

  function submit() {
    if (total === null) return save.setError(timeInputError(h, m));
    void save.run(
      async () => (mode.kind === "edit" ? actions.tiempo.setTimeEntry(mode.checkinId, total, topic) : actions.tiempo.addTime(mode.habitId, total, topic)),
      { success: finish("Tiempo guardado") },
    );
  }

  return (
    <>
      {mode.kind !== "edit" ? <Intro asset="code">Anota cuánto rato le dedicaste hoy.</Intro> : null}
      <ChipRow>
        {QUICK_TIMES.map((q) => (
          <Chip
            key={q.minutes}
            label={q.label}
            selected={total === q.minutes}
            onPress={() => {
              setH(String(Math.floor(q.minutes / 60)));
              setM(String(q.minutes % 60));
              save.setError(null);
            }}
          />
        ))}
      </ChipRow>
      <Cols>
        <NumberInput label="Horas" placeholder="0" value={h} onChangeText={setH} />
        <NumberInput label="Minutos" placeholder="0" value={m} onChangeText={setM} />
      </Cols>
      <Txt v="mono" accessibilityLiveRegion="polite">{total === null ? "-" : formatDuration(total)}</Txt>
      <Input label={preset === "study" ? "Qué estudiaste (opcional)" : "Tema (opcional)"} value={topic} maxLength={60} autoComplete="off" onChangeText={setTopic} />
      <FieldNote error={save.error} />
      <Button label="Guardar" pending={save.pending} onPress={submit} />
      {mode.kind === "checkin" ? (
        <Button label="Solo marcar" variant="secondary" disabled={save.pending} onPress={() => void save.run(() => actions.tiempo.checkInWithoutTime(mode.habitId), { success: finish() })} />
      ) : null}
      {mode.kind !== "edit" ? (
        <Button
          label={MEASURE_LINK_TEXT}
          icon="timer"
          variant="ghost"
          onPress={() => {
            onFinished();
            go(`/habitos/${mode.habitId}/pomodoro`);
          }}
        />
      ) : existing ? (
        <DeleteInline
          label="Borrar registro"
          text="Se borrará el tiempo de este día. Tu check-in no cambia."
          pending={save.pending}
          onConfirm={() => void save.run(() => actions.tiempo.deleteTimeEntry(mode.checkinId), { success: finish("Tiempo borrado") })}
        />
      ) : null}
    </>
  );
}
