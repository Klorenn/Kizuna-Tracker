import { useState } from "react";
import { Pressable, View } from "react-native";
import { REJECT_LABEL, REJECT_REASONS, type RejectReason } from "@/lib/challenge-form";
import { actions } from "../api/actions";
import { useAction } from "../api/use-action";
import { PhosphorIcon } from "../icons/svg";
import { useTheme } from "../theme/ThemeProvider";
import { Button, FieldNote, ListCard, Sheet, Txt } from "../ui";

type Props = {
  checkinId: string;
  ownerName: string;
  /** Photos you have already rejected from this person in this challenge. */
  rejectedCount: number;
};

export function RejectSheet({ open, onClose, checkinId, ownerName, rejectedCount }: Props & { open: boolean; onClose: () => void }) {
  const { colors } = useTheme();
  const [reason, setReason] = useState<RejectReason | null>(null);
  const save = useAction();
  const history =
    rejectedCount === 0
      ? `Es la primera foto que rechazas en este reto. ${ownerName} también lo ve.`
      : `En este reto rechazaste ${rejectedCount} ${rejectedCount === 1 ? "foto" : "fotos"}. ${ownerName} también lo ve.`;
  return (
    <Sheet
      open={open}
      title="Rechazar foto"
      onClose={onClose}
      footer={
        <>
          <FieldNote error={save.error} />
          <Button label="Rechazar foto" disabled={!reason} pending={save.pending} onPress={() => reason && void save.run(() => actions.retos.rejectCheckin(checkinId, reason), { success: onClose })} />
          <Button label="Cancelar" variant="ghost" onPress={onClose} />
        </>
      }
    >
      <Txt color="muted">{`${ownerName} verá el motivo. Si la rechazas, este check-in no cuenta para el reto.`}</Txt>
      <View accessibilityRole="radiogroup" accessibilityLabel="Motivo">
        <ListCard>
          {REJECT_REASONS.map((r) => {
            const on = r === reason;
            return (
              <Pressable key={r} accessibilityRole="radio" accessibilityLabel={REJECT_LABEL[r]} accessibilityState={{ checked: on }} onPress={() => setReason(r)} style={{ minHeight: 52, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16 }}>
                <View style={{ width: 22, height: 22, alignItems: "center", justifyContent: "center", borderRadius: 11, borderWidth: 1.5, borderColor: on ? colors.accent : colors.outlineStrong }}>
                  {on ? <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: colors.accent }} /> : null}
                </View>
                <Txt v={on ? "bodyMedium" : "body"} style={{ flex: 1 }}>{REJECT_LABEL[r]}</Txt>
                {on ? <PhosphorIcon name="check" color={colors.accent} /> : null}
              </Pressable>
            );
          })}
        </ListCard>
      </View>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <PhosphorIcon name="eye-slash" size={16} color={colors.muted} />
        <Txt v="small" color="muted" style={{ flex: 1 }}>{history}</Txt>
      </View>
    </Sheet>
  );
}

/** "Rechazar foto" button of the detail screen, with its sheet. */
export function RejectPhotoButton(props: Props) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="secondary" icon="x" label="Rechazar foto" onPress={() => setOpen(true)} />
      <RejectSheet {...props} open={open} onClose={() => setOpen(false)} />
    </>
  );
}
