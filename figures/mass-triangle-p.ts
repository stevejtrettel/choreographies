// P's family over the mass triangle.
// P is the collinear brake orbit at the base of the 2:3:4 island: the light body (2) in the middle,
// at rest at x ≈ 0.077, half period ≈ 1.77. Followed from 2:3:4 over the lattice of mass ratios by
// continuation (slop/prototypes/mass-survey/family.ts), with its exact split stability.
//
// Three triangles: stable along the line (blue, darker = more margin, 2 − |T_along|), stable off the
// line (orange, likewise), and both together (green where both hold). White: unstable. Gray: P's
// family not found there (it ends, or folds back).
//
//   node figures/mass-triangle-p.ts [--family=output/mass-survey/family-P-h0.005.json] [--zoom=0.42] [--out=mass-triangle-p]

import { readFileSync } from "node:fs";

import { dataUrl } from "./lib/raster.ts";
import { done, writeFigure } from "./lib/render.ts";
import { FONT, INK, INK_SOFT, STROKE, TEXT_WIDTH } from "./lib/style.ts";
import { attrs, label, svgDocument } from "./lib/svg.ts";

const opt = (k: string, d: string) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
// P's family, followed by continuation (slop/prototypes/mass-survey/family.ts; output/, not in git).
const FILE = opt("family", "output/mass-survey/family-P-h0.005.json");
interface Orbit { i: number; j: number; masses: number[]; x: number; halfPeriod: number; along: number; off: number }
const data = JSON.parse(readFileSync(FILE, "utf8")) as { h: number; results: Orbit[] };
const H = data.h, key = (i: number, j: number) => `${i},${j}`;
const family = new Map(data.results.map((r) => [key(r.i, r.j), r]));
console.log(`${FILE}: P's family at ${family.size} mass ratios (m1 ≤ m2), h = ${H}`);

// Layout: three triangles across the text width; or, with --zoom=<m3 max>, three strips stacked,
// each the whole text width, showing only m3 ≤ the given value (everything happens low down).
const ZOOM = Number(opt("zoom", "1"));
const STACK = ZOOM < 1, GAPX = 14, GAPY = 24;
const SIDE = STACK ? TEXT_WIDTH : (TEXT_WIDTH - 2 * GAPX) / 3, TH = (SIDE * Math.sqrt(3)) / 2, PH = ZOOM * TH, TOP = 14;
const out: string[] = [];
const panelAt = (p: number) => (STACK ? { left: 0, top: TOP + p * (PH + GAPY) } : { left: p * (SIDE + GAPX), top: TOP });
/** Page point of masses (m1, ·, m3) in a panel: m1 bottom left, m2 bottom right, m3 up. */
const P = (o: { left: number; top: number }, m1: number, m3: number): [number, number] => [o.left + SIDE * (1 - m1 - m3 + m3 / 2), o.top + TH * (ZOOM - m3)];
const shade = (rgb: number[], t: number) => rgb.map((c) => Math.round(255 + (c - 255) * (0.25 + 0.75 * t)));
const BLUE = [42, 120, 214], ORANGE = [235, 104, 52], GREEN = [27, 150, 100], GRAY = [221, 220, 214], WHITE = [255, 255, 255];
const margin = (t: number) => Math.max(0, Math.min(1, (2 - Math.abs(t)) / 2));

type Paint = (o: Orbit | undefined) => number[];
const panels: [string, Paint][] = [
  ["along the line", (o) => (!o ? GRAY : Math.abs(o.along) < 2 ? shade(BLUE, margin(o.along)) : WHITE)],
  ["off the line", (o) => (!o ? GRAY : Math.abs(o.off) < 2 ? shade(ORANGE, margin(o.off)) : WHITE)],
  ["both", (o) => (!o ? GRAY : Math.abs(o.along) < 2 && Math.abs(o.off) < 2 ? shade(GREEN, Math.min(margin(o.along), margin(o.off))) : WHITE)],
];
/** P's orbit at the masses (m1, ·, m3): the nearest lattice point; the m1 > m2 half by mirror. */
const N = Math.round(1 / H);
const orbitAt = (m1: number, m3: number) => {
  const j = Math.round(m3 / H);
  let i = Math.round(m1 / H);
  if (i > N - i - j) i = N - i - j; // the lattice point's mirror image, m1 ↔ m2
  return family.get(key(i, j));
};
const DPI = 450, DOT = 72 / DPI;
panels.forEach(([title, paint], p) => {
  const o = panelAt(p), w = Math.round(SIDE / DOT), hpx = Math.round(PH / DOT), pixels = new Uint8Array(w * hpx * 4);
  for (let py = 0; py < hpx; py++) for (let px = 0; px < w; px++) {
    const m3 = ZOOM - ((py + 0.5) * DOT) / TH, m2 = ((px + 0.5) * DOT) / SIDE - m3 / 2, m1 = 1 - m2 - m3;
    if (m1 < 0 || m2 < 0 || m3 < 0) continue;
    const c = paint(orbitAt(m1, m3)), k = 4 * (py * w + px);
    pixels[k] = c[0]!; pixels[k + 1] = c[1]!; pixels[k + 2] = c[2]!; pixels[k + 3] = 255;
  }
  out.push(`<image${attrs({ x: o.left, y: o.top, width: SIDE, height: PH, preserveAspectRatio: "none", href: dataUrl({ width: w, height: hpx, channels: 4, data: pixels }) })}/>`);
  // The outline: the triangle, cut at the top of the strip when zoomed.
  const outline = STACK
    ? [P(o, 1, 0), P(o, 0, 0), P(o, 0, ZOOM), P(o, 1 - ZOOM, ZOOM)]
    : [P(o, 1, 0), P(o, 0, 0), P(o, 0, 1)];
  out.push(`<polygon points="${outline.map((c) => c.join(",")).join(" ")}"${attrs({ fill: "none", stroke: INK, "stroke-width": STROKE.outline, "stroke-linejoin": "round" })}/>`);
  out.push(label(STACK ? o.left + 2 : o.left + SIDE / 2, o.top - 4, `\\text{${title}}`, { anchor: STACK ? "start" : "middle", size: FONT.label }));
  const mark = (m1: number, m3: number, name: string, side: 1 | -1) => {
    const [x, y] = P(o, m1, m3);
    out.push(`<circle${attrs({ cx: x, cy: y, r: 1.3, fill: "none", stroke: INK, "stroke-width": 0.6 })}/>`);
    out.push(label(x + side * 3, y - 2.5, name, { anchor: side > 0 ? "start" : "end", size: FONT.tiny, fill: INK, halo: true }));
  };
  mark(1 / 3, 2 / 9, "3:4:2", 1); mark(4 / 9, 2 / 9, "4:3:2", -1);
  if (ZOOM > 1 / 3) mark(1 / 3, 1 / 3, "1:1:1", 1);
  out.push(label(o.left + 1, o.top + PH + 8, "m_1", { anchor: "start", size: FONT.tiny, fill: INK_SOFT }));
  out.push(label(o.left + SIDE - 1, o.top + PH + 8, "m_2", { anchor: "end", size: FONT.tiny, fill: INK_SOFT }));
  if (!STACK) out.push(label(o.left + SIDE / 2 + 4, o.top + 3, "m_3 \\text{(middle)}", { size: FONT.tiny, fill: INK_SOFT }));
});

const height = STACK ? TOP + 3 * PH + 2 * GAPY + 11 : TOP + TH + 11;
const OUT = opt("out", "mass-triangle-p");
await writeFigure(STACK ? `${OUT}-zoom` : OUT, svgDocument(TEXT_WIDTH, height, out.join("\n")));
await done();
