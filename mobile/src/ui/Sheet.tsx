import { useState, type ReactNode } from "react";
import { KeyboardAvoidingView, Modal, Pressable, ScrollView, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTheme } from "../theme/ThemeProvider";
import { Button, IconButton } from "./Button";
import { FieldNote } from "./Field";
import { Txt } from "./Txt";

/** Bottom sheet: scrim, grabber, title with close; the back button closes it. Its content scrolls when it is long. */
export function Sheet({ open, title, onClose, children, footer }: { open: boolean; title: string; onClose: () => void; children: ReactNode; /** stays visible under the scrolling content */ footer?: ReactNode }) {
  const { colors, radius } = useTheme();
  const { bottom } = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  return (
    <Modal visible={open} transparent animationType="slide" statusBarTranslucent navigationBarTranslucent onRequestClose={onClose}>
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1, justifyContent: "flex-end" }}>
        <Pressable accessible={false} importantForAccessibility="no" onPress={onClose} style={{ position: "absolute", top: 0, right: 0, bottom: 0, left: 0, backgroundColor: colors.scrim }} />
        <View accessibilityViewIsModal style={{ maxHeight: height * 0.9, flexShrink: 1, paddingTop: 8, paddingBottom: 16 + bottom, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg, backgroundColor: colors.surface }}>
          <View style={{ alignSelf: "center", width: 36, height: 5, borderRadius: 3, backgroundColor: colors.line }} />
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingLeft: 20, paddingRight: 8, paddingVertical: 8 }}>
            <Txt v="title" accessibilityRole="header" style={{ flex: 1 }}>{title}</Txt>
            <IconButton icon="x" label="Cerrar" onPress={onClose} />
          </View>
          <ScrollView style={{ flexGrow: 0, flexShrink: 1 }} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 16, paddingHorizontal: 20, paddingTop: 8, paddingBottom: footer ? 16 : 0 }}>
            {children}
          </ScrollView>
          {footer ? <View style={{ gap: 8, paddingHorizontal: 20 }}>{footer}</View> : null}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

/** A question before something that cannot be undone. `onConfirm` may be async: it shows the spinner meanwhile. */
export function ConfirmSheet({ open, title, body, confirm, cancel = "Cancelar", danger = true, error, onConfirm, onClose }: { open: boolean; title: string; body?: ReactNode; confirm: string; cancel?: string; danger?: boolean; error?: string | null; onConfirm: () => unknown; onClose: () => void }) {
  const [pending, setPending] = useState(false);
  return (
    <Sheet open={open} title={title} onClose={onClose}>
      {typeof body === "string" ? <Txt color="muted">{body}</Txt> : body}
      <FieldNote error={error} />
      <View style={{ gap: 8 }}>
        <Button
          label={confirm}
          variant={danger ? "danger" : "primary"}
          pending={pending}
          onPress={async () => {
            setPending(true);
            try {
              await onConfirm();
            } finally {
              setPending(false);
            }
          }}
        />
        <Button label={cancel} variant="secondary" onPress={onClose} />
      </View>
    </Sheet>
  );
}
