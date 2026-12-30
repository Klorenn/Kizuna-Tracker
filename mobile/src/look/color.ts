/** The colour math CSS does for the web (color-mix, relative oklch), for hex colours. */
type Rgb = [number, number, number];
export const rgb = (hex: string): Rgb => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as Rgb;
const hex = (c: number[]) => `#${c.map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, "0")).join("")}`;

/** color-mix(in srgb, a pct%, b) */
export function mix(a: string, pct: number, b: string): string {
  const [x, y] = [rgb(a), rgb(b)];
  return hex(x.map((v, i) => (v * pct + y[i] * (100 - pct)) / 100));
}

/** The colour at `pct` % opacity, as React Native reads it. */
export const alpha = (color: string, pct: number): string => (pct >= 100 ? color : `rgba(${rgb(color).join(",")},${pct / 100})`);

const lin = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const gam = (v: number) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);

/** oklch(from color l c h), with each channel changed by `change` (hue in degrees). */
export function oklchFrom(color: string, change: (c: { l: number; c: number; h: number }) => { l: number; c: number; h: number }): string {
  const [r, g, b] = rgb(color).map((v) => lin(v / 255));
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  const next = change({ l: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, c: Math.hypot(A, B), h: (Math.atan2(B, A) * 180) / Math.PI });
  const [a2, b2] = [next.c * Math.cos((next.h * Math.PI) / 180), next.c * Math.sin((next.h * Math.PI) / 180)];
  const L = (next.l + 0.3963377774 * a2 + 0.2158037573 * b2) ** 3;
  const M = (next.l - 0.1055613458 * a2 - 0.0638541728 * b2) ** 3;
  const S = (next.l - 0.0894841775 * a2 - 1.291485548 * b2) ** 3;
  return hex(
    [4.0767416621 * L - 3.3077115913 * M + 0.2309699292 * S, -1.2684380046 * L + 2.6097574011 * M - 0.3413193965 * S, -0.0041960863 * L - 0.7034186147 * M + 1.707614701 * S].map((v) => gam(v) * 255),
  );
}
/** The same colour with its hue turned. */
export const turn = (color: string, degrees: number) => oklchFrom(color, (c) => ({ ...c, h: c.h + degrees }));
