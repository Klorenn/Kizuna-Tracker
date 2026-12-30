import { habitSoft } from "../habits/HabitIcon";
import { useTheme } from "../theme/ThemeProvider";

/** A group's identity color: solid and soft. */
export function useTint(color: string | null | undefined): { solid: string; soft: string } {
  const theme = useTheme();
  return { solid: theme.habitColor(color), soft: habitSoft(theme, color) };
}
