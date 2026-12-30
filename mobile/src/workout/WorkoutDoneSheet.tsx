import { View } from "react-native";
import type { LogType } from "@/domain/logs";
import { PhosphorIcon } from "../icons/svg";
import { useTheme } from "../theme/ThemeProvider";
import { Button, CelebrationSheet, Txt } from "../ui";

/** "Entrenamiento cumplido": closes by itself after one pass of the cat, unless touched. */
export function WorkoutDoneSheet({ open, streakLabel, note, logType, onClose, onLog }: {
  open: boolean;
  streakLabel: string | null;
  note: string;
  logType: LogType;
  onClose: () => void;
  /** "Registrar entrenamiento": the flow closes the sheet and moves to the logger. */
  onLog: () => void;
}) {
  const { colors } = useTheme();
  return (
    <CelebrationSheet open={open} title="Entrenamiento cumplido" asset="lift" onClose={onClose}>
      {streakLabel ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <PhosphorIcon name="flame" size={16} color={colors.ink} />
          <Txt v="mono" style={{ flex: 1, fontSize: 17, lineHeight: 23 }}>{streakLabel}</Txt>
        </View>
      ) : null}
      <Txt color="muted">{note}</Txt>
      {logType === "workout" ? <Button small variant="secondary" label="Registrar entrenamiento" onPress={onLog} style={{ marginTop: 8 }} /> : null}
    </CelebrationSheet>
  );
}
