import { useRouter } from "expo-router";
import { useState, type ComponentRef, type ReactNode, type RefObject } from "react";
import { ActivityIndicator, KeyboardAvoidingView, RefreshControl, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { Saved } from "../data/use-saved";
import { useTheme } from "../theme/ThemeProvider";
import { Backdrop } from "../look/Backdrop";
import { Cat } from "../components/Cat";
import { Button, IconButton } from "./Button";
import { Txt } from "./Txt";

/** Goes back, or to `fallback` when this screen was the first one (a push, a link). */
export function useBack(fallback: string = "/"): () => void {
  const router = useRouter();
  return () => (router.canGoBack() ? router.back() : router.replace(fallback as never));
}

type Status = Pick<Saved<unknown>, "data" | "savedAt" | "failed" | "refreshing" | "refresh">;

/** "datos de 14:05", or with the day when the copy is older than today. */
export function savedLabel(savedAt: number | null, now: Date = new Date()): string {
  if (!savedAt) return "";
  const d = new Date(savedAt);
  const p = (n: number) => String(n).padStart(2, "0");
  const time = `${p(d.getHours())}:${p(d.getMinutes())}`;
  return d.toDateString() === now.toDateString() ? `datos de ${time}` : `datos del ${d.getDate()}/${d.getMonth() + 1}, ${time}`;
}

export type ScreenProps = {
  title?: string;
  /** shows the back button; a string is where it goes when there is nothing behind */
  back?: boolean | string;
  /** buttons on the right of the title */
  actions?: ReactNode;
  /** The `useSaved` result(s) behind the screen: pull to refresh, the "sin conexión" line, first load and its retry. */
  saved?: Status | Status[];
  /** fixed under the scroll (a main button) */
  footer?: ReactNode;
  /** no scroll of its own: the children are a list or a map */
  fixed?: boolean;
  scrollRef?: RefObject<ComponentRef<typeof ScrollView> | null>;
  testID?: string;
  children: ReactNode;
};

/**
 * Frame of every screen: title, 20 px margins, 24 px between blocks. With `saved`, children render only when there is
 * data; until then it shows the loader, or the failed read with "Reintentar".
 */
export function Screen({ title, back = false, actions, saved, footer, fixed = false, scrollRef, testID, children }: ScreenProps) {
  const { colors } = useTheme();
  const { top } = useSafeAreaInsets();
  const goBack = useBack(typeof back === "string" ? back : "/");
  const [pulling, setPulling] = useState(false);
  const list = saved ? (Array.isArray(saved) ? saved : [saved]) : [];
  const missing = list.some((s) => s.data === undefined);
  const failed = list.some((s) => s.failed);
  const refresh = async () => {
    setPulling(true);
    try {
      await Promise.all(list.map((s) => s.refresh()));
    } finally {
      setPulling(false);
    }
  };
  const header =
    title || back || actions ? (
      <View style={{ minHeight: 52, flexDirection: "row", alignItems: "center", gap: 4, paddingLeft: back ? 8 : 20, paddingRight: 8 }}>
        {back ? <IconButton icon="caret-left" label="Atrás" onPress={goBack} /> : null}
        {title ? <Txt v={back ? "title" : "heading"} accessibilityRole="header" numberOfLines={2} style={{ flex: 1 }}>{title}</Txt> : <View style={{ flex: 1 }} />}
        {actions}
      </View>
    ) : null;
  const stale = !missing && failed ? <Txt v="small" color="muted" numberOfLines={1}>{`Sin conexión · ${savedLabel(list.find((s) => s.failed)?.savedAt ?? null)}`}</Txt> : null;
  const body = missing ? <Waiting failed={failed && !list.some((s) => s.refreshing)} onRetry={() => void refresh()} /> : children;
  return (
    // it measures itself from its parent, which starts under the status bar
    <KeyboardAvoidingView behavior="padding" keyboardVerticalOffset={top} testID={testID} style={{ flex: 1, backgroundColor: colors.bg }}>
      <Backdrop under="statusBar" />
      {header}
      {fixed ? (
        <View style={{ flex: 1 }}>
          {stale ? <View style={{ paddingHorizontal: 20 }}>{stale}</View> : null}
          {body}
        </View>
      ) : (
        <ScrollView
          ref={scrollRef}
          style={{ flex: 1 }}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ flexGrow: 1, gap: 24, paddingHorizontal: 20, paddingTop: 8, paddingBottom: 32 }}
          refreshControl={list.length ? <RefreshControl refreshing={pulling} onRefresh={() => void refresh()} colors={[colors.accent]} progressBackgroundColor={colors.surface} /> : undefined}
        >
          {stale}
          {body}
        </ScrollView>
      )}
      {footer && !missing ? <View style={{ gap: 8, paddingHorizontal: 20, paddingVertical: 12, borderTopWidth: 1, borderTopColor: colors.line, backgroundColor: colors.bg }}>{footer}</View> : null}
    </KeyboardAvoidingView>
  );
}

function Waiting({ failed, onRetry }: { failed: boolean; onRetry: () => void }) {
  const { colors } = useTheme();
  return (
    <View style={{ flex: 1, minHeight: 240, alignItems: "center", justifyContent: "center", gap: 16, paddingHorizontal: 24 }}>
      {failed ? (
        <>
          <Txt center color="muted">No pudimos cargar esta pantalla. Revisa tu conexión.</Txt>
          <Button label="Reintentar" variant="secondary" small style={{ alignSelf: "center" }} onPress={onRetry} />
        </>
      ) : (
        <ActivityIndicator accessibilityLabel="Cargando" color={colors.accent} />
      )}
    </View>
  );
}

export function EmptyState({ title, body, action, mark }: { title: string; body: string; action?: ReactNode; mark?: ReactNode }) {
  const { colors } = useTheme();
  return (
    <View style={{ alignItems: "center", gap: 16, paddingHorizontal: 24, paddingVertical: 32 }}>
      {mark ?? <Cat accent={colors.cat} size={110} />}
      <Txt v="subtitle" center>{title}</Txt>
      <Txt color="muted" center>{body}</Txt>
      {action}
    </View>
  );
}
