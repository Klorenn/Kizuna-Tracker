import { useState } from "react";
import { PhosphorIcon } from "../icons/svg";
import { useTheme } from "../theme/ThemeProvider";
import { Input } from "../ui";

/** The search field of Amigos and Explorar; the keyboard's search key sends it. */
export function PeopleSearch({ defaultValue = "", onSearch }: { defaultValue?: string; onSearch: (q: string) => void }) {
  const { colors } = useTheme();
  const [q, setQ] = useState(defaultValue);
  return (
    <Input
      label="Buscar por nombre o @usuario"
      hideLabel
      placeholder="Buscar por nombre o @usuario"
      value={q}
      onChangeText={setQ}
      onSubmitEditing={() => onSearch(q)}
      returnKeyType="search"
      autoCapitalize="none"
      autoCorrect={false}
      maxLength={41}
      trailing={<PhosphorIcon name="magnifying-glass" color={colors.muted} />}
    />
  );
}
