import type { Background } from "@/lib/background";
import { mix, turn } from "./color";

/**
 * The web's CSS backgrounds (the `[data-bg]` rules of src/app/globals.css) as one SVG of the exact size asked for. Same
 * geometry: percentages of the page, "farthest corner" radii, and patterns of a fixed size. The layers of a rule are
 * listed top first in CSS and painted bottom first here.
 */
export type BackdropColors = { accent: string; ink: string; paper: string };
type Input = BackdropColors & { width: number; height: number; /** a settings tile: some shapes are drawn closer */ preview?: boolean };
/** colour, opacity 0 to 100, place 0 to 100 */
type Stop = [string, number, number];

const PETAL = "M0 0C-5.5 -6 -6.5 -13 -1.5 -17L0 -14.5L1.5 -17C6.5 -13 5.5 -6 0 0Z";
const blossom = (x: number, y: number, r: number, k: number) => `<g transform="translate(${x} ${y}) rotate(${r}) scale(${k})">${[0, 72, 144, 216, 288].map((a) => `<path d="${PETAL}" transform="rotate(${a})"/>`).join("")}</g>`;
const petal = (x: number, y: number, r: number, k: number) => `<path d="${PETAL}" transform="translate(${x} ${y}) rotate(${r}) scale(${k})"/>`;
const ASANOHA = "M0 0L40 69.282M40 0L0 69.282M0 0L40 0M0 34.641L40 34.641M0 69.282L40 69.282M20 11.547L0 0M20 11.547L40 0M20 11.547L20 34.641M0 23.094L0 0M0 23.094L20 34.641M0 23.094L-20 34.641M40 23.094L40 0M40 23.094L20 34.641M40 23.094L60 34.641M20 57.735L20 34.641M20 57.735L0 69.282M20 57.735L40 69.282M0 46.188L20 34.641M0 46.188L-20 34.641M0 46.188L0 69.282M40 46.188L20 34.641M40 46.188L60 34.641M40 46.188L40 69.282";
const FUJI = "M0 200L0 182C80 172 130 122 170 52L185 31Q200 23 215 31L230 52C270 122 320 172 400 182L400 200ZM170 52L185 31Q200 23 215 31L230 52L219 66L207 53L197 68L186 55L176 66Z";

const n = (v: number) => String(Math.round(v * 100) / 100);
const up = (deg: number) => { const a = (deg * Math.PI) / 180; return [Math.sin(a), -Math.cos(a)] as const; };

/** Overlapping waves: of each circle only the cap its neighbours leave in sight. */
const WAVES = [1, 2, 3].flatMap((row) =>
  (row % 2 ? [-20, 20, 60] : [0, 40]).flatMap((cx) =>
    [[19.2, 59.65], [13.2, 54.25], [7.2, 54.7]].map(([r, half]) => {
      const [x, y] = up(half);
      return `<path d="M${n(cx - x * r)} ${n(row * 10 + y * r)}A${r} ${r} 0 0 1 ${n(cx + x * r)} ${n(row * 10 + y * r)}"/>`;
    }),
  ),
).join("");

/** The SVG of a drawn background; null for the plain one, the prints and the own photo. */
export function backdropXml(bg: Background, { accent, ink, paper, width: W, height: H, preview = false }: Input): string | null {
  const defs: string[] = [];
  const id = () => `d${defs.length}`;
  const stops = (list: Stop[]) => list.map(([c, o, at]) => `<stop offset="${n(at)}%" stop-color="${c}" stop-opacity="${n(o / 100)}"/>`).join("");
  const page = (fill: string, opacity = 100) => `<rect width="${n(W)}" height="${n(H)}" fill="${fill}" fill-opacity="${opacity / 100}"/>`;
  const band = (x: number, y: number, w: number, h: number, o: number) => `<rect x="${n((x * W) / 100)}" y="${n((y * H) / 100)}" width="${n((w * W) / 100)}" height="${n((h * H) / 100)}" fill="${accent}" fill-opacity="${o / 100}"/>`;
  /** linear-gradient(angle, ...) over the page */
  const linear = (angle: number, list: Stop[]) => {
    const [x, y] = up(angle);
    const half = (Math.abs(W * x) + Math.abs(H * y)) / 2;
    const me = id();
    defs.push(`<linearGradient id="${me}" gradientUnits="userSpaceOnUse" x1="${n(W / 2 - x * half)}" y1="${n(H / 2 - y * half)}" x2="${n(W / 2 + x * half)}" y2="${n(H / 2 + y * half)}">${stops(list)}</linearGradient>`);
    return page(`url(#${me})`);
  };
  const far = (x: number, y: number) => Math.hypot(Math.max(x, 100 - x) * W, Math.max(y, 100 - y) * H) / 100;
  /** a flat circle whose radius is a % of the distance to the farthest corner */
  const disc = (x: number, y: number, r: number, c: string, o: number) => `<circle cx="${n((x * W) / 100)}" cy="${n((y * H) / 100)}" r="${n((r * far(x, y)) / 100)}" fill="${c}" fill-opacity="${o / 100}"/>`;
  const oval = (rx: number, ry: number, x: number, y: number, fill: string, o = 100) => `<ellipse cx="${n((x * W) / 100)}" cy="${n((y * H) / 100)}" rx="${n(rx)}" ry="${n(ry)}" fill="${fill}" fill-opacity="${o / 100}"/>`;
  /** a soft blob, gone at `end` % of its radii */
  const glow = (rx: number, ry: number, x: number, y: number, c: string, o: number, end: number) => {
    const me = id();
    defs.push(`<radialGradient id="${me}">${stops([[c, o, 0], [c, 0, 100]])}</radialGradient>`);
    return oval((rx * end) / 100, (ry * end) / 100, x, y, `url(#${me})`);
  };
  /** a repeated tile; its opacity is applied to the whole, so strokes that cross do not add up */
  const tiles = (w: number, h: number, inner: string, o: number, transform = "") => {
    const me = id();
    defs.push(`<pattern id="${me}" patternUnits="userSpaceOnUse" width="${w}" height="${h}"${transform ? ` patternTransform="${transform}"` : ""}>${inner}</pattern>`);
    return `<g opacity="${o / 100}">${page(`url(#${me})`)}</g>`;
  };
  /** a slice of a circle around a point, angles clockwise from the top */
  const slice = (x: number, y: number, from: number, to: number, c: string, o: number) => {
    const [cx, cy, r] = [(x * W) / 100, (y * H) / 100, 3 * Math.hypot(W, H)];
    const [a, m, b] = [up(from), up((from + to) / 2), up(to)];
    return `<path d="M${n(cx)} ${n(cy)}${[a, m, b].map((p) => `L${n(cx + p[0] * r)} ${n(cy + p[1] * r)}`).join("")}Z" fill="${c}" fill-opacity="${o / 100}"/>`;
  };
  const wash = (pct: number, end: number, angle = 180) => linear(angle, [[mix(accent, pct, paper), 100, 0], [paper, 100, end]]);

  const draw: Partial<Record<Background, () => string[]>> = {
    bruma: () => [wash(36, 62)],
    puntos: () => [tiles(18, 18, `<circle cx="9" cy="9" r="1.35" fill="${ink}"/>`, 30)],
    lineas: () => [tiles(12, 12, `<rect width="1" height="12" fill="${ink}"/>`, 14, "rotate(45)")],
    aurora: () => [glow(0.7 * W, 0.4 * H, 25, 100, accent, 32, 70), glow(0.55 * W, 0.35 * H, 100, 35, accent, 36, 70), glow(0.6 * W, 0.4 * H, 10, 0, accent, 55, 70)],
    atardecer: () => [linear(160, [[mix(accent, 44, paper), 100, 0], [paper, 100, 48], [mix(accent, 24, paper), 100, 100]])],
    cuadros: () => [tiles(24, 24, `<rect width="24" height="1" fill="${ink}"/><rect y="1" width="1" height="23" fill="${ink}"/>`, 13)],
    olas: () => [tiles(60, 30, `<g transform="scale(1.5)" fill="none" stroke="${accent}" stroke-width="1.5">${WAVES}</g>`, 34)],
    asanoha: () => [tiles(44, 76.21, `<path transform="scale(1.1)" d="${ASANOHA}" fill="none" stroke="${accent}" stroke-width="1.1" stroke-linecap="round"/>`, 32)],
    shippo: () => {
      const at = [[20, 20], [0, 0], [40, 0], [0, 40], [40, 40]];
      const circles = (r: number) => at.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="${r}"/>`).join("");
      return [tiles(44, 44, `<g transform="scale(1.1)"><g fill="none" stroke="${accent}" stroke-width="1.3">${circles(20)}</g><g fill="${accent}">${circles(2.2)}</g></g>`, 32)];
    },
    sakura: () => [
      wash(22, 70),
      tiles(170, 170, `<g transform="scale(${170 / 140})" fill="${accent}">${blossom(30, 34, 10, 1)}${blossom(100, 96, -18, 1.25)}${blossom(112, 24, 30, 0.6)}${blossom(44, 112, 50, 0.7)}${petal(72, 58, 40, 0.8)}${petal(14, 82, -35, 0.7)}${petal(82, 14, 110, 0.6)}${petal(128, 62, -70, 0.7)}${petal(76, 128, 15, 0.6)}</g>`, 48),
    ],
    asahi: () => [...[-4, -3, -2, -1, 0, 1, 2, 3, 4].map((i) => slice(50, 100, 24 * i - 6, 24 * i + 6, accent, 24)), disc(50, 100, 16.2, accent, 62)],
    fuji: () => [wash(30, 75), disc(74, 20, 9.2, accent, 60), `<path transform="translate(0 ${n(H - W / 2)}) scale(${W / 400})" fill-rule="evenodd" fill="${accent}" fill-opacity="0.5" d="${FUJI}"/>`],
    prisma: () => [
      glow(0.5 * W, 0.34 * H, 0, 78, turn(accent, 140), 40, 72),
      glow(0.6 * W, 0.4 * H, 85, 100, turn(accent, -70), 50, 72),
      glow(0.5 * W, 0.36 * H, 100, 18, turn(accent, 70), 50, 72),
      glow(0.55 * W, 0.38 * H, 0, 0, accent, 58, 72),
    ],
    ondas: () => [
      linear(180, [[accent, 14, 0], [accent, 0, 55]]),
      oval(0.797 * W, 0.398 * H, 80, 130, turn(accent, -40), 26),
      oval(0.747 * W, 0.349 * H, 20, 125, accent, 34),
      oval(0.697 * W, 0.299 * H, 50, 118, turn(accent, 40), 46),
    ],
    facetas: () => [slice(28, 34, 200, 262, accent, 44), slice(28, 34, 262, 328, turn(accent, 50), 34), slice(28, 34, 396, 462, turn(accent, -50), 30), slice(28, 34, 462, 520, accent, 16)],
    horizonte: () => [band(0, 61.8, 100, 0.2, 46), band(0, 62, 100, 38, 16)],
    circulo: () => [preview ? disc(72, 40, 28.5, accent, 40) : disc(72, 26, (17 * Math.max(W, H)) / far(72, 26), accent, 40)],
    arco: () => [0, 1, 2, 3, 4, 5].map((i) => `<circle cx="${n(W)}" cy="${n(H)}" r="${n((far(100, 100) * (9.25 + 18 * i)) / 100)}" fill="none" stroke="${accent}" stroke-opacity="0.4" stroke-width="${n(Math.max(0.5, far(100, 100) * 0.005))}"/>`),
    diagonal: () => [linear(118, [[accent, 0, 58], [accent, 22, 58.1]])],
    luna: () => [`<circle cx="${n(0.7 * W)}" cy="${n(0.24 * H)}" r="${n(0.1555 * far(70, 24))}" fill="none" stroke="${accent}" stroke-opacity="0.46" stroke-width="${n(0.009 * far(70, 24))}"/>`],
    esquina: () => [disc(0, 100, 32.1, accent, 26)],
    franja: () => [band(78, 0, 8, 100, 22)],
    niveles: () => [band(0, 70, 100, 10, 12), band(0, 80, 100, 10, 22), band(0, 90, 100, 10, 34)],
    cintas: () => {
      const [a, b] = [turn(accent, 40), turn(accent, -40)];
      return [linear(135, [[a, 0, 20], [a, 30, 20], [a, 30, 34], [a, 0, 34], [accent, 0, 46], [accent, 26, 46], [accent, 26, 58], [accent, 0, 58], [b, 0, 70], [b, 24, 70], [b, 24, 86], [b, 0, 86]])];
    },
    burbujas: () => [disc(78, 90, 9.1, turn(accent, 120), 36), disc(30, 66, 14.1, turn(accent, -60), 28), disc(84, 34, 17.1, turn(accent, 60), 30), disc(18, 16, 11.1, accent, 40)],
    eclipse: () => [glow(far(50, 32), far(50, 32), 50, 32, accent, 14, 60), disc(42, 36, 20.1, accent, 34), disc(60, 28, 20.1, turn(accent, 50), 38)],
  };
  const layers = draw[bg]?.().join("");
  if (!layers) return null;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${n(W)}" height="${n(H)}" viewBox="0 0 ${n(W)} ${n(H)}"><defs>${defs.join("")}</defs>${layers}</svg>`;
}
