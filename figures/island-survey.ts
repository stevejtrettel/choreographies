// An island survey on its lattice (slop/prototypes/section/survey.ts with --pass, any masses; output/,
// not in git): one pixel per start.
//   --escaper: each escape colored by the body that left (the paper's body colors by mass), black if
//              the start stayed bound for all its crossings.
//   --time:    each escape colored by when it left (log of crossings: pale = at once, deep red = late),
//              black if the start stayed bound for all its crossings.
//   --drift:   the bound starts colored by frequency drift (log10; dark: tori, bright: chaos), the
//              escapes gray, lighter the longer they lasted.
// The centre orbit's rest points (the survey's x0) are marked c.
//
//   node figures/island-survey.ts <survey folder>… --escaper|--drift|--time [--range=-11,-2] [--name=<output>]
// Several folders: the passes of one render (same box), drawn at the finest spacing; a coarser
// start fills its block until the finer passes are there.

import { readFileSync } from "node:fs";

import { namesByMass } from "./lib/mass-disc.ts";
import { dataUrl } from "./lib/raster.ts";
import { done, writeFigure } from "./lib/render.ts";
import { colorOfName, FONT, INK, INK_SOFT, PAPER, STROKE, TEXT_WIDTH } from "./lib/style.ts";
import { attrs, label, svgDocument } from "./lib/svg.ts";

const dirs = process.argv.slice(2).filter((a) => !a.startsWith("--")), dir = dirs[0];
if (!dir) { console.log("usage: figures/island-survey.ts <survey folder>… --escaper|--drift"); process.exit(1); }
const DRIFT = process.argv.includes("--drift"), TIME = process.argv.includes("--time");
const TRAMP = [[250, 246, 236], [253, 208, 140], [240, 120, 60], [190, 30, 40], [110, 10, 40]];
const timeColor = (n: number, N: number) => {
  const t = Math.min(1, Math.log(Math.max(1, n)) / Math.log(N)) * (TRAMP.length - 1), i = Math.min(TRAMP.length - 2, Math.floor(t)), f = t - i;
  return [0, 1, 2].map((c) => Math.round(TRAMP[i]![c]! * (1 - f) + TRAMP[i + 1]![c]! * f));
};
type Config = { crossings: number; render: { box: [number, number, number, number]; h: number; pass: number }; masses?: number[]; x0?: number[] };
type Row = { x: number; y: number; i: number; j: number; stopped: string; crossings: number; escaper: number | null; diffusion: number | null; size: number };
const configs = dirs.map((d) => JSON.parse(readFileSync(`${d}/config.json`, "utf8")) as Config), config = configs[0]!;
const spacing = (c: Config) => c.render.h / 2 ** (c.render.pass - 1);
const h = Math.min(...configs.map(spacing));
// Each start with its block size in cells of the finest spacing; coarse first, so finer ones paint over.
const rows = dirs.flatMap((d, k) => readFileSync(`${d}/results.jsonl`, "utf8").split("\n").filter(Boolean)
  .map((l) => ({ ...(JSON.parse(l) as Row), size: Math.round(spacing(configs[k]!) / h) }))).sort((a, b) => b.size - a.size);
const masses = config.masses ?? [3, 4, 2], NAME = namesByMass(masses);
const [x0, x1, y0, y1] = config.render.box;
console.log(`${dirs.join(" + ")}: ${rows.length} starts, masses ${masses.join(":")}, spacing ${h}`);

// Drift ramp as in kam-island.ts.
const [D_LO, D_HI] = (process.argv.find((a) => a.startsWith("--range="))?.slice(8) ?? "-11,-2").split(",").map(Number) as [number, number];
const RAMP = [[28, 22, 60], [58, 50, 132], [42, 110, 160], [60, 170, 140], [190, 210, 80], [255, 236, 120]];
const driftColor = (d: number) => {
  const t = Math.min(1, Math.max(0, (d - D_LO) / (D_HI - D_LO))) * (RAMP.length - 1), i = Math.min(RAMP.length - 2, Math.floor(t)), f = t - i;
  return [0, 1, 2].map((c) => Math.round(RAMP[i]![c]! * (1 - f) + RAMP[i + 1]![c]! * f));
};
const hex = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const color = (r: Row): number[] => {
  const bound = r.stopped === "returns";
  if (DRIFT) {
    if (bound && r.diffusion != null) return driftColor(r.diffusion);
    const g = Math.round(188 + (36 * Math.log(Math.max(1, r.crossings))) / Math.log(config.crossings));
    return [g, g, g];
  }
  if (bound) return [0, 0, 0];
  if (TIME) return timeColor(r.crossings, config.crossings);
  return r.escaper != null ? hex(colorOfName(NAME[r.escaper]!)) : [255, 255, 255];
};

// One pixel per lattice cell: column i, row j (y = y0 + j h). Row 0 (the axis, not surveyed) repeats
// row 1, so the picture reaches down to y = 0.
const w = Math.round((x1 - x0) / h) + 1, hp = Math.round((y1 - y0) / h) + 1, pixels = new Uint8Array(w * hp * 4);
const paint = (i: number, j: number, c: number[]) => {
  if (i < 0 || i >= w || j < 0 || j >= hp) return;
  const o = 4 * ((hp - 1 - j) * w + i);
  pixels[o] = c[0]!; pixels[o + 1] = c[1]!; pixels[o + 2] = c[2]!; pixels[o + 3] = 255;
};
for (const r of rows) {
  const ci = Math.round((r.x - x0) / h), cj = Math.round((r.y - y0) / h), c = color(r), lo = -Math.floor(r.size / 2);
  for (let dj = lo; dj < lo + r.size; dj++) for (let di = lo; di < lo + r.size; di++) paint(ci + di, cj + dj, c);
}
for (let i = 0; i < w; i++) { const o1 = 4 * ((hp - 2) * w + i), o0 = 4 * ((hp - 1) * w + i); for (let k = 0; k < 4; k++) pixels[o0 + k] = pixels[o1 + k]!; }

const margin = { left: 30, right: 8, top: 8, bottom: DRIFT || TIME ? 40 : 22 };
const width = TEXT_WIDTH - margin.left - margin.right, height = (width * (y1 - y0)) / (x1 - x0);
const X = (x: number) => margin.left + ((x - x0) / (x1 - x0)) * width, Y = (y: number) => margin.top + ((y1 - y) / (y1 - y0)) * height;
const out: string[] = [];
// The cells are centred on the lattice points: x from x0 − h/2, y from y0 − h/2 (clipped at the frame).
const cx0 = X(x0 - h / 2), cy0 = Y(y0 + (hp - 1) * h + h / 2);
out.push(`<svg${attrs({ x: margin.left, y: margin.top, width, height, overflow: "hidden" })}><image${attrs({ x: cx0 - margin.left, y: cy0 - margin.top, width: (w * h * width) / (x1 - x0), height: (hp * h * height) / (y1 - y0), preserveAspectRatio: "none", style: "image-rendering:pixelated", href: dataUrl({ width: w, height: hp, channels: 4, data: pixels }) })}/></svg>`);
out.push(`<rect${attrs({ x: margin.left, y: margin.top, width, height, fill: "none", stroke: INK, "stroke-width": STROKE.outline })}/>`);
for (const x of (config.x0 ?? []).filter((v) => v >= x0 && v <= x1)) {
  out.push(`<circle${attrs({ cx: X(x), cy: Y(0), r: 2, fill: DRIFT ? PAPER : INK, stroke: DRIFT ? INK : PAPER, "stroke-width": 0.6 })}/>`);
  out.push(label(X(x) + 4, Y(0) - 3, "c", { halo: true }));
}

const tick = { stroke: INK_SOFT, "stroke-width": STROKE.hair }, small = { size: FONT.small, fill: INK_SOFT } as const;
const steps = (a: number, b: number, d: number) => Array.from({ length: Math.floor((b - a) / d + 1e-6) + 1 }, (_, k) => +(Math.ceil(a / d - 1e-9) * d + k * d).toFixed(6)).filter((v) => v <= b + 1e-9);
const DX = x1 - x0 > 0.06 ? 0.02 : 0.01, DY = y1 - y0 > 0.04 ? 0.01 : 0.005, fx = DX < 0.01 ? 3 : 2, fy = DY < 0.01 ? 3 : 2;
for (const x of steps(x0, x1, DX)) {
  out.push(`<line${attrs({ x1: X(x), y1: Y(y0), x2: X(x), y2: Y(y0) + 2.5, ...tick })}/>`);
  out.push(label(X(x), Y(y0) + 10, x.toFixed(fx), { anchor: "middle", ...small }));
}
for (const y of steps(y0, y1, DY)) {
  out.push(`<line${attrs({ x1: X(x0) - 2.5, y1: Y(y), x2: X(x0), y2: Y(y), ...tick })}/>`);
  out.push(label(X(x0) - 4, Y(y) + 2.5, y.toFixed(fy), { anchor: "end", ...small }));
}
out.push(label(X(x1), Y(y0) + 19, "x", { anchor: "end", size: FONT.label }));
out.push(label(X(x0) - (fy > 2 ? 26 : 22), Y(y1) + 3, "y", { size: FONT.label }));
if (DRIFT) {
  const bw = 120, bh = 5, bx = X(x1) - bw, by = Y(y0) + 26, n = 60;
  for (let k = 0; k < n; k++) { const [r, g, b] = driftColor(D_LO + ((k + 0.5) / n) * (D_HI - D_LO)); out.push(`<rect${attrs({ x: bx + (k * bw) / n, y: by, width: bw / n + 0.2, height: bh, fill: `rgb(${r},${g},${b})` })}/>`); }
  out.push(`<rect${attrs({ x: bx, y: by, width: bw, height: bh, fill: "none", stroke: INK_SOFT, "stroke-width": STROKE.hair })}/>`);
  for (let d = D_LO; d <= D_HI; d += 3) out.push(label(bx + ((d - D_LO) / (D_HI - D_LO)) * bw, by + bh + 7, `${d}`, { anchor: "middle", ...small }));
  out.push(label(bx - 4, by + bh, "\\text{frequency drift, log}_{10}", { anchor: "end", ...small }));
}
if (TIME) {
  const N = config.crossings, bw = 120, bh = 5, bx = X(x1) - bw, by = Y(y0) + 26, n = 60;
  for (let k = 0; k < n; k++) { const [r, g, b] = timeColor(Math.exp(((k + 0.5) / n) * Math.log(N)), N); out.push(`<rect${attrs({ x: bx + (k * bw) / n, y: by, width: bw / n + 0.2, height: bh, fill: `rgb(${r},${g},${b})` })}/>`); }
  out.push(`<rect${attrs({ x: bx, y: by, width: bw, height: bh, fill: "none", stroke: INK_SOFT, "stroke-width": STROKE.hair })}/>`);
  for (const c of [1, 10, 100, 1000, N].filter((c, i, a) => c <= N && a.indexOf(c) === i)) out.push(label(bx + (Math.log(c) / Math.log(N)) * bw, by + bh + 7, `${c}`, { anchor: "middle", ...small }));
  out.push(`<rect${attrs({ x: bx - 40, y: by, width: 8, height: bh, fill: "#000" })}/>`);
  out.push(label(bx - 29, by + bh, "\\text{bound}", small));
  out.push(label(bx - 46, by + bh, "\\text{crossings before escape}", { anchor: "end", ...small }));
}

// Named by the survey folder: island-889 → island-889-drift.
const name = `${process.argv.find((a) => a.startsWith("--name="))?.slice(7) ?? dir.replace(/\/$/, "").split("/").pop()}-${DRIFT ? "drift" : TIME ? "time" : "escaper"}`;
await writeFigure(name, svgDocument(TEXT_WIDTH, margin.top + height + margin.bottom, out.join("\n")));
await done();
