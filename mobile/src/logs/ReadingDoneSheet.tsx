import { CelebrationSheet, Txt } from "../ui";

/** "Lectura registrada" with the reading cat. */
export function ReadingDoneSheet({ open, pages, onClose }: { open: boolean; pages: number; onClose: () => void }) {
  return (
    <CelebrationSheet open={open} title="Lectura registrada" asset="read" onClose={onClose}>
      <Txt v="mono">{`${pages} ${pages === 1 ? "página" : "páginas"}`}</Txt>
      <Txt color="muted">Quedó en tu lectura de hoy.</Txt>
    </CelebrationSheet>
  );
}
