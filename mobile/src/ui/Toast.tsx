import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { View } from "react-native";
import { useTheme } from "../theme/ThemeProvider";
import { Txt } from "./Txt";

const ToastContext = createContext<(message: string) => void>(() => undefined);
/** `const toast = useToast(); toast("Link copiado")` */
export const useToast = () => useContext(ToastContext);

/** One short confirmation at a time, over every screen, gone after 2.5 s. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const { colors, radius } = useTheme();
  const [toast, setToast] = useState<{ message: string; n: number } | null>(null);
  const show = useCallback((message: string) => setToast((t) => ({ message, n: (t?.n ?? 0) + 1 })), []);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2500);
    return () => clearTimeout(t);
  }, [toast]);
  return (
    <ToastContext.Provider value={show}>
      {children}
      {toast ? (
        <View pointerEvents="none" accessibilityLiveRegion="polite" style={{ position: "absolute", left: 20, right: 20, bottom: 96, alignItems: "center" }}>
          <View style={{ maxWidth: 384, paddingHorizontal: 16, paddingVertical: 12, borderRadius: radius.md, backgroundColor: colors.ink, elevation: 4 }}>
            <Txt v="small" center style={{ color: colors.paper }}>{toast.message}</Txt>
          </View>
        </View>
      ) : null}
    </ToastContext.Provider>
  );
}
