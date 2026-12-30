import { useEffect, useState } from "react";
import { View } from "react-native";
import { useAction } from "../api/use-action";
import { FieldNote, ListRow, Toggle } from "../ui";

/** A saved yes/no. The switch flips at once and goes back, with the retry copy, when the save fails. */
export function SwitchRow({ icon, label, hint, value, save }: { icon: string; label: string; hint: string; value: boolean; save: (next: boolean) => Promise<{ ok: true } | { ok: false; error: string }> }) {
  const [picked, setPicked] = useState<boolean | null>(null);
  const { run, pending, error } = useAction();
  useEffect(() => setPicked(null), [value]);
  const toggle = async (next: boolean) => {
    setPicked(next);
    if (!(await run(() => save(next)))) setPicked(null);
  };
  return (
    <>
      <ListRow icon={icon} label={label} hint={hint} trailing={<Toggle label={label} checked={picked ?? value} disabled={pending} onChange={(v) => void toggle(v)} />} />
      {error ? <View style={{ paddingHorizontal: 16, paddingBottom: 12 }}><FieldNote error="No pudimos guardar los cambios. Inténtalo de nuevo." /></View> : null}
    </>
  );
}
