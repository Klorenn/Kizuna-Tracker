import { createContext, useContext, useMemo, type ReactNode } from "react";
import { useColorScheme } from "react-native";
import { useLook } from "../look/store";
import { resolveTheme, type Theme } from "./theme";

const ThemeContext = createContext<Theme | null>(null);

/** The look of this phone (src/look/store), following the system's light or dark when it says so. */
export function ThemeProvider({ children }: { children: ReactNode }) {
  const systemScheme = useColorScheme();
  const { theme: mode, color: accent, customHex, background, strength, surface } = useLook();
  const theme = useMemo(() => resolveTheme({ accent, mode, systemScheme, customHex, background, strength, surface }), [accent, mode, systemScheme, customHex, background, strength, surface]);
  return <ThemeContext.Provider value={theme}>{children}</ThemeContext.Provider>;
}

const FALLBACK = resolveTheme({ accent: "indigo", mode: "light", systemScheme: null });

/** The current theme; the light indigo theme when rendered outside a provider (tests, error screens). */
export function useTheme(): Theme {
  return useContext(ThemeContext) ?? FALLBACK;
}
