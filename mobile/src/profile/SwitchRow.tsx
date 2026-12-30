import { useEffect, useState } from "react";
import { View } from "react-native";
import type { SettingChange } from "../offline/settings";
import { useSetting } from "../offline/use-setting";
import { FieldNote, ListRow, Toggle } from "../ui";

/** A saved yes/no. The switch flips at once and goes back, with the retry copy, when the server refuses it. */
export function SwitchRow({ icon, label, hint, value, change }: { icon: string; label: string; hint: string; value: boolean; change: (next: boolean) => SettingChange }) {
  const [picked, setPicked] = useState<boolean | null>(null);
  const { run, pending, error } = useSetting();
  useEffect(() => setPicked(null), [value]);
  const toggle = async (next: boolean) => {
    setPicked(next);
    if (!(await run(change(next)))) setPicked(null);
  };
  return (
    <>
      <ListRow icon={icon} label={label} hint={hint} trailing={<Toggle label={label} checked={picked ?? value} disabled={pending} onChange={(v) => void toggle(v)} />} />
      {error ? <View style={{ paddingHorizontal: 16, paddingBottom: 12 }}><FieldNote error="No pudimos guardar los cambios. Inténtalo de nuevo." /></View> : null}
    </>
  );
}
