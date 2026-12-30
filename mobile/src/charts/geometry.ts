export type Slot = { x: number; w: number };

/** `n` equal columns over `width` with `gap` px between them. */
export function columns(n: number, width: number, gap: number): Slot[] {
  const w = Math.max(0, (width - gap * (n - 1)) / n);
  return Array.from({ length: n }, (_, i) => ({ x: i * (w + gap), w }));
}

/** The bar inside its column: at most `max` px wide, centered. */
export function barIn(col: Slot, max: number): Slot {
  const w = Math.min(max, col.w);
  return { x: col.x + (col.w - w) / 2, w };
}

/** Columns and bars of the check-in charts. At each side of a bar: 8 px, or a fifth of its column when `tight` (12 months). */
export function checkinSlots(n: number, width: number, tight = false): { col: Slot; bar: Slot }[] {
  return columns(n, width, 0).map((col) => ({ col, bar: barIn(col, Math.max(2, tight ? col.w * 0.6 : col.w - 16)) }));
}

/** Height in px of `value` when `span` fills `plot`: 0 draws nothing, any other value at least 2 px. */
export const barHeight = (value: number, span: number, plot: number): number =>
  value === 0 || span <= 0 ? 0 : Math.max(2, Math.round((Math.abs(value) / span) * plot));

/** A bar from its baseline `y`, with the far corners rounded; `down` hangs it below the baseline. */
export function barPath({ x, w }: Slot, y: number, h: number, down = false, radius = 4): string {
  const r = Math.min(radius, h, w / 2);
  const s = down ? 1 : -1;
  const end = y + s * h;
  return `M${x} ${y}V${end - s * r}Q${x} ${end} ${x + r} ${end}H${x + w - r}Q${x + w} ${end} ${x + w} ${end - s * r}V${y}Z`;
}

/** Stacked segments from the baseline up: `y` is the top of each one. Zero values take no room. */
export function stack(values: number[], max: number, plot: number): { y: number; h: number }[] {
  let base = plot;
  return values.map((v) => {
    const h = max > 0 ? (v / max) * plot : 0;
    base -= h;
    return { y: base, h };
  });
}

/** A smooth line through the points that never overshoots them (d3's monotone X curve). `x` must grow. */
export function monotonePath(pts: { x: number; y: number }[]): string {
  if (pts.length === 0) return "";
  const n = pts.length;
  const dx = pts.slice(1).map((p, i) => p.x - pts[i].x || 1);
  const slope = pts.slice(1).map((p, i) => (p.y - pts[i].y) / dx[i]);
  const inner = (i: number) => {
    const [a, b] = [slope[i - 1], slope[i]];
    const mean = (a * dx[i] + b * dx[i - 1]) / (dx[i - 1] + dx[i]);
    return (Math.sign(a) + Math.sign(b)) * Math.min(Math.abs(a), Math.abs(b), 0.5 * Math.abs(mean)) || 0;
  };
  const t = pts.map((_, i) => (i > 0 && i < n - 1 ? inner(i) : 0));
  if (n === 2) t[0] = t[1] = slope[0];
  if (n > 2) {
    t[0] = (3 * slope[0] - t[1]) / 2;
    t[n - 1] = (3 * slope[n - 2] - t[n - 2]) / 2;
  }
  const f = (v: number) => Number(v.toFixed(2));
  return pts.slice(1).reduce((d, p, i) => {
    const a = pts[i];
    const k = dx[i] / 3;
    return `${d}C${f(a.x + k)} ${f(a.y + k * t[i])} ${f(p.x - k)} ${f(p.y - k * t[i + 1])} ${f(p.x)} ${f(p.y)}`;
  }, `M${f(pts[0].x)} ${f(pts[0].y)}`);
}
