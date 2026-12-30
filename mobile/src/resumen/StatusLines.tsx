import { Txt } from "../ui";

/**
 * The status lines under the readout, one paragraph each, in order. `reserve` keeps a second line's height even while it
 * is empty, so a status that appears later (pending, then confirmed) moves nothing.
 */
export function StatusLines({ lines, reserve = false }: { lines: string[]; reserve?: boolean }) {
  const shown = reserve && lines.length < 2 ? [...lines, "\u00a0"] : lines;
  return (
    <>
      {shown.map((l, i) => <Txt key={i} v="small">{l}</Txt>)}
    </>
  );
}
