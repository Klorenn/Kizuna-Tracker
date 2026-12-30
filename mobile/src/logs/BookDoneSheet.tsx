import { CelebrationSheet, Txt } from "../ui";

/** "Terminaste Dune" with the jumping cat. */
export function BookDoneSheet({ open, title, onClose }: { open: boolean; title: string; onClose: () => void }) {
  return (
    <CelebrationSheet open={open} title={`Terminaste ${title}`} asset="jump" onClose={onClose}>
      <Txt color="muted">Lo pasamos a tus libros terminados.</Txt>
    </CelebrationSheet>
  );
}
