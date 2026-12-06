// The island around the linearly stable periodic brake orbit for masses 2, 3, 4 (the paper's §9).
//
//   node figures/kam-island.ts
//
// Masses as in the paper: m2 = 3 at (−1/2, 0), m3 = 4 at (1/2, 0), m1 = 2 at (x, y). Each
// start (x, y) is run until a body escapes or t = 1000 mean crossing times. White: no body
// has escaped by then. Gray: one has. H1 is Ivan Hristov's stable orbit
// (the one of §9), H2 a second.
//
// Data: data/decay/island-342.json (spacing 0.001).

import { readFileSync } from "node:fs";

import { brake342Section as Brake } from "../src/index.ts";
import { namesByMass } from "./lib/mass-disc.ts";
import { dataUrl } from "./lib/raster.ts";
import { done, writeFigure } from "./lib/render.ts";
import { colorOfName, FONT, INK, INK_SOFT, PAPER, STROKE, TEXT_WIDTH } from "./lib/style.ts";
import { attrs, label, svgDocument } from "./lib/svg.ts";

interface MapData {
  readonly x0: number; readonly y0: number; readonly spacing: number; readonly cols: number; readonly rows: number;
  readonly settings: { readonly tMax: number };
  readonly panels: readonly { readonly masses: number[]; readonly codes: number[]; readonly times: number[] }[];
}
// --decay=<file>: another decay map (any masses; with --escaper), e.g. the Nov 25 near-equal island.
const DECAY = process.argv.find((a) => a.startsWith("--decay="))?.slice(8);
const file = DECAY ?? "island-342";
const data = JSON.parse(readFileSync(DECAY ?? new URL(`../data/decay/${file}.json`, import.meta.url), "utf8")) as MapData;
const panel = DECAY ? data.panels[0]! : data.panels.find((p) => p.masses.join() === Brake.MASSES.join())!;
const IS342 = panel.masses.join() === Brake.MASSES.join();
console.log(`data: ${file} (spacing ${data.spacing})`);

/** The window drawn. */
const DRIFT = process.argv.includes("--drift"); // the survey, survivors colored by frequency drift
const SURVEY = DRIFT || process.argv.includes("--survey");
// The demo's survey (the old computer's output, not in git): 24 083 starts, 10 000 crossings each.
// --results=<file>: another results file of the same form (e.g. the drift at fewer crossings,
// slop/prototypes/section/calibrate.ts); --name=<suffix> for its output.
const SURVEY_FILE = process.argv.find((a) => a.startsWith("--results="))?.slice(10) ?? `${process.env.HOME}/Desktop/choreographies/output/section/survey/island/results.jsonl`;
const SUFFIX = process.argv.find((a) => a.startsWith("--name="))?.slice(7);
// --escaper: the decay map's whole window, each start colored by the body that escapes (the paper's
// body colors: blue the lightest, mass 2; green mass 3; orange the heaviest, mass 4), black if none
// has escaped by tMax.
const ESCAPER = process.argv.includes("--escaper");
const [x0, y0, x1, y1] = ESCAPER ? [data.x0, data.y0, data.x0 + (data.cols - 1) * data.spacing, data.y0 + (data.rows - 1) * data.spacing]
  : SURVEY ? [0.045, 0, 0.105, 0.045] : [0.055, 0, 0.105, 0.04];

// White if no body escapes by tMax, gray if one does.
const NAME = namesByMass(panel.masses); // the paper names of the bodies at A, B, C (3:4:2: 3, 2, 1)
function color(code: number, _t: number): readonly number[] | null {
  if (code < 0) return null;
  if (ESCAPER) return code === 3 ? [0, 0, 0] : code > 3 ? [255, 255, 255] : hex(colorOfName(NAME[code]!));
  return code === 3 ? [255, 255, 255] : [196, 195, 189];
}

// ---- the page
const DOT = 72 / 600;
const margin = { left: 30, right: 8, top: 8, bottom: DRIFT ? 40 : 22 };

// Drift (log10 of the change in the two frequencies between the halves of 10 000 crossings): dark
// for tori (≲ −7), through the resonance zones (−5 … −3), to bright for chaos (≳ −2).
// --range=lo,hi: the drifts the ramp spans (default −11 … −2); beyond them, its end colors.
const [D_LO, D_HI] = (process.argv.find((a) => a.startsWith("--range="))?.slice(8) ?? "-11,-2").split(",").map(Number) as [number, number];
const RAMP = [[28, 22, 60], [58, 50, 132], [42, 110, 160], [60, 170, 140], [190, 210, 80], [255, 236, 120]];
function driftColor(d: number): number[] {
  const t = Math.min(1, Math.max(0, (d - D_LO) / (D_HI - D_LO))) * (RAMP.length - 1), i = Math.min(RAMP.length - 2, Math.floor(t)), f = t - i;
  return [0, 1, 2].map((c) => Math.round(RAMP[i]![c]! * (1 - f) + RAMP[i + 1]![c]! * f));
}
const hex = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const width = SURVEY || ESCAPER ? TEXT_WIDTH - margin.left - margin.right : 300, height = (width * (y1 - y0)) / (x1 - x0);
const W = margin.left + width + margin.right, H = margin.top + height + margin.bottom;
const X = (x: number) => margin.left + ((x - x0) / (x1 - x0)) * width;
const Y = (y: number) => margin.top + ((y1 - y) / (y1 - y0)) * height;

// The map: from the demo's survey if asked (--survey: one cell of its 0.000125 lattice per pixel), else
// from the decay map (each dot of a 600 dpi raster shows its nearest start).
let image: { w: number; h: number; pixels: Uint8Array };
if (SURVEY) {
  const STEP = 0.000125, w = Math.round((x1 - x0) / STEP), h = Math.round((y1 - y0) / STEP), pixels = new Uint8Array(w * h * 4);
  const rows = readFileSync(SURVEY_FILE, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l) as { phase: string; x: number; y: number; crossings: number; stopped: string; diffusion: number | null });
  const size: Record<string, number> = { grid: 4, fine: 2, line: 1 };
  // Coarse first, so finer starts paint over them.
  for (const r of rows.filter((r) => size[r.phase]).sort((a, b) => size[b.phase]! - size[a.phase]!)) {
    const n = size[r.phase]!, ci = Math.round((r.x - x0) / STEP), cj = Math.round((r.y - y0) / STEP), lo = -Math.floor(n / 2);
    // White: survived all 10 000 crossings. Gray, lighter the longer it lasted (log of crossings).
    const g = r.stopped === "returns" ? 255 : Math.round(188 + 36 * Math.log(Math.max(1, r.crossings)) / Math.log(10000));
    const rgb = DRIFT && r.stopped === "returns" && r.diffusion != null ? driftColor(r.diffusion) : [g, g, g];
    for (let dj = lo; dj < lo + n; dj++) for (let di = lo; di < lo + n; di++) {
      const i = ci + di, jj = cj + dj;
      if (i < 0 || i >= w || jj < 0 || jj >= h) continue;
      const o = 4 * ((h - 1 - jj) * w + i);
      pixels[o] = rgb[0]!; pixels[o + 1] = rgb[1]!; pixels[o + 2] = rgb[2]!; pixels[o + 3] = 255;
    }
  }
  image = { w, h, pixels };
} else {
  const w = Math.round(width / DOT), h = Math.round(height / DOT), pixels = new Uint8Array(w * h * 4);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const x = x0 + ((i + 0.5) / w) * (x1 - x0), y = y1 - ((j + 0.5) / h) * (y1 - y0);
    const c = Math.round((x - data.x0) / data.spacing), r = Math.round((y - data.y0) / data.spacing);
    if (c < 0 || c >= data.cols || r < 0 || r >= data.rows) continue;
    const k = r * data.cols + c, rgb = color(panel.codes[k]!, panel.times[k]!);
    if (!rgb) continue;
    const o = 4 * (j * w + i);
    pixels[o] = rgb[0]!; pixels[o + 1] = rgb[1]!; pixels[o + 2] = rgb[2]!; pixels[o + 3] = 255;
  }
  image = { w, h, pixels };
}

const out: string[] = [];
out.push(`<image${attrs({ x: margin.left, y: margin.top, width, height, preserveAspectRatio: "none", href: dataUrl({ width: image.w, height: image.h, channels: 4, data: image.pixels }) })}/>`);
out.push(`<rect${attrs({ x: margin.left, y: margin.top, width, height, fill: "none", stroke: INK, "stroke-width": STROKE.outline })}/>`);

// The stable orbits.
const orbit = (x: number, y: number, name: string) => {
  out.push(`<circle${attrs({ cx: X(x), cy: Y(y), r: 2, fill: INK, stroke: PAPER, "stroke-width": 0.6 })}/>`);
  out.push(label(X(x) + 4, Y(y) - 3, name, { halo: true }));
};
if (IS342) orbit(Brake.IVAN.H1.x, Brake.IVAN.H1.y, "H_1");
if (IS342) orbit(Brake.IVAN.H2.x, Brake.IVAN.H2.y, "H_2");
// --mark=x1,x2,…: rest points on the axis of the stable collinear orbit (other masses), marked c.
for (const x of (process.argv.find((a) => a.startsWith("--mark="))?.slice(7) ?? "").split(",").filter(Boolean).map(Number)) orbit(x, 0, "c");
// P: the collinear periodic orbit the island surrounds (the light body shuttling between the other
// two through collisions; found by Newton along the axis, regularized: slop/prototypes/periodic-newton/).
if (IS342) orbit(0.07700356293284, 0, "P");

// Axes.
const tick = { stroke: INK_SOFT, "stroke-width": STROKE.hair };
const small = { size: FONT.small, fill: INK_SOFT } as const;
const steps = (a: number, b: number, d: number) => Array.from({ length: Math.floor((b - a) / d + 1e-6) + 1 }, (_, k) => +(Math.ceil(a / d - 1e-9) * d + k * d).toFixed(6)).filter((v) => v <= b + 1e-9);
for (const x of ESCAPER ? steps(x0, x1, 0.02) : SURVEY ? [0.05, 0.06, 0.07, 0.08, 0.09, 0.1] : [0.06, 0.07, 0.08, 0.09, 0.1]) {
  out.push(`<line${attrs({ x1: X(x), y1: Y(y0), x2: X(x), y2: Y(y0) + 2.5, ...tick })}/>`);
  out.push(label(X(x), Y(y0) + 10, x.toFixed(2), { anchor: "middle", ...small }));
}
for (const y of ESCAPER ? steps(y0, y1, 0.01) : [0, 0.01, 0.02, 0.03, 0.04]) {
  out.push(`<line${attrs({ x1: X(x0) - 2.5, y1: Y(y), x2: X(x0), y2: Y(y), ...tick })}/>`);
  out.push(label(X(x0) - 4, Y(y) + 2.5, y.toFixed(2), { anchor: "end", ...small }));
}
out.push(label(X(x1), Y(y0) + 19, "x", { anchor: "end", size: FONT.label }));
out.push(label(X(x0) - 22, Y(y1) + 3, "y", { size: FONT.label }));

// The drift's color bar, under the axis on the right.
if (DRIFT) {
  const bw = 120, bh = 5, bx = X(x1) - bw, by = Y(y0) + 26, n = 60;
  for (let k = 0; k < n; k++) {
    const [r, g, b] = driftColor(D_LO + ((k + 0.5) / n) * (D_HI - D_LO));
    out.push(`<rect${attrs({ x: bx + (k * bw) / n, y: by, width: bw / n + 0.2, height: bh, fill: `rgb(${r},${g},${b})` })}/>`);
  }
  out.push(`<rect${attrs({ x: bx, y: by, width: bw, height: bh, fill: "none", stroke: INK_SOFT, "stroke-width": STROKE.hair })}/>`);
  for (const d of Array.from({ length: D_HI - D_LO + 1 }, (_, i) => D_LO + i).filter((d, _, a) => a.length <= 6 || (d - D_LO) % 3 === 0)) out.push(label(bx + ((d - D_LO) / (D_HI - D_LO)) * bw, by + bh + 7, `${d}`, { anchor: "middle", ...small }));
  out.push(label(bx - 4, by + bh, "\\text{frequency drift, log}_{10}", { anchor: "end", ...small }));
}

await writeFigure(ESCAPER ? (DECAY ? `escaper-${panel.masses.join("-")}` : "kam-island-escaper") : DRIFT ? `kam-island-drift${SUFFIX ? `-${SUFFIX}` : ""}` : "kam-island", svgDocument(W, H, out.join("\n")));
await done();
