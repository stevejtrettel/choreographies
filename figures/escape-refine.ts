// Escape for equal masses at three grid sizes (a draft for the paper's Fig. 4).
//
// Frames: cells of 32, 16, 8, 4 nodes of the 1024 grid (16 to 128 cells from L to the edge; cells
// across the domain's walls are read by symmetry), each frame splitting every cell of the one
// before into 2 × 2 (that earlier grid drawn faintly). One start per cell, colored by the body that
// escapes; if that start is undecided, the nearest decided start of the cell instead (gray only
// where none is decided). The picture changes completely with each split. Last: the same cells of
// 4, each colored by the additive mix of its decided starts (of 16).
//
//   node figures/escape-refine.ts

import { readFileSync } from "node:fs";
import { DOMAIN_HEIGHT as S3, inDomain } from "../src/index.ts";
import { binCounts, codeSym, nodeOf, sampleColor, UNDECIDED } from "./lib/escape-wedge.ts";
import { dataUrl } from "./lib/raster.ts";
import { done, writeFigure } from "./lib/render.ts";
import { colorOfName, FONT, INK, INK_SOFT, rgb, STROKE } from "./lib/style.ts";
import { attrs, domainPath, label, svgDocument } from "./lib/svg.ts";

// --layout=1: two rows of three: cells of 32, 16, 8 | 4, 2, then the color mix of 4.
// --layout=2: two rows of three: 32, 16, 8 | 4, the color mix of 4, and a slot for a
// higher-resolution color mix (drawn as a placeholder until that data exists).
// --layout=3: the six panels of layout 1, and beside them, two rows tall, a higher-resolution
// mix read from a PNG (--big=<path>, transparent outside the domain).
// Default: one row of five (32, 16, 8, 4, the mix).
const LAYOUT = process.argv.find((a) => a.startsWith("--layout="))?.split("=")[1] ?? "row";
type Frame = { size: number; mode: "sample" | "additive" | "placeholder" };
const FRAMES: Frame[] = LAYOUT === "1" || LAYOUT === "3"
  ? [32, 16, 8, 4, 2].map((size) => ({ size, mode: "sample" as const })).concat([{ size: 4, mode: "additive" }])
  : LAYOUT === "2"
    ? [32, 16, 8, 4].map((size) => ({ size, mode: "sample" as const })).concat([{ size: 4, mode: "additive" }, { size: 4, mode: "placeholder" }])
    : [32, 16, 8, 4].map((size) => ({ size, mode: "sample" as const })).concat([{ size: 4, mode: "additive" }]);
const COLS = LAYOUT === "row" ? 5 : 3, ROWS = Math.ceil(FRAMES.length / COLS);
const DOT = 72 / 600;
const gap = COLS === 5 ? 10 : LAYOUT === "3" ? 10 : 14, rowGap = 14, bigGap = 16;
const margin = { left: 10, right: 6, top: LAYOUT === "3" ? 14 : 6, bottom: 12 };
const width = COLS === 5 ? 60 : LAYOUT === "3"
  ? (360 - margin.left - margin.right - 2 * gap - bigGap - rowGap / Math.sqrt(3)) / 5
  : Math.min(90, (360 - margin.left - margin.right - (COLS - 1) * gap) / COLS), height = width * (S3 / 0.5);

// The grid point of every page dot of a panel, once.
const w = Math.round(width / DOT), h = Math.round(height / DOT);
const nodes = new Array(w * h);
for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
  const x = ((i + 0.5) / w) * 0.5, y = (1 - (j + 0.5) / h) * S3;
  nodes[j * w + i] = inDomain(x, y) ? nodeOf(x, y) : null;
}

// The one start of a cell: its corner node (outside the wedge, read by symmetry); if that start is
// undecided, the decided start of the cell nearest the corner. Nodes are searched in square rings
// about the corner (by max(dk, dl), then distance), so a cell and its corner child, which share
// the corner, pick the same start whenever the child has a decided one. Undecided only if every
// start of the cell is.
const ORDER = new Map<number, [number, number][]>();
function order(size: number): [number, number][] {
  let o = ORDER.get(size);
  if (!o) {
    o = [];
    for (let dk = 0; dk < size; dk++) for (let dl = 0; dl < size; dl++) o.push([dk, dl]);
    o.sort((a, b) => Math.max(a[0], a[1]) - Math.max(b[0], b[1]) || a[0] ** 2 + a[1] ** 2 - b[0] ** 2 - b[1] ** 2 || a[0] - b[0]);
    ORDER.set(size, o);
  }
  return o;
}
function sampleOf(bk: number, bl: number, size: number): number {
  let first = 255;
  for (const [dk, dl] of order(size)) {
    const c = codeSym(bk * size + dk, bl * size + dl);
    if (c < UNDECIDED) return c;
    if (first === 255) first = c;
  }
  return first;
}

// Additive color: each body adds its color, in linear light, as far as it is present. A body
// escaping from at least a third of the cell's starts lights its color fully; so one body alone is
// its own color, an even three-way mix is the sum of the three (nearly white), two bodies make their
// sum. Undecided starts are left out.
const linear = (c: number) => { const u = c / 255; return u <= 0.04045 ? u / 12.92 : ((u + 0.055) / 1.055) ** 2.4; };
const gamma = (u: number) => Math.round(255 * (u <= 0.0031308 ? 12.92 * u : 1.055 * Math.min(1, u) ** (1 / 2.4) - 0.055));
// White balance: scale each channel so the three body colors, fully lit, sum to white. Without it an
// even three-way split comes out pale lavender (the green is the weakest channel).
const BALANCE = [0, 1, 2].map((i) => 1 / [1, 2, 3].reduce((s, n) => s + linear(rgb(colorOfName(n))[i]!), 0));
function additive(counts: readonly number[], name: readonly number[]): number[] | null {
  const decided = counts[0]! + counts[1]! + counts[2]!;
  if (decided === 0) return counts[4] === 0 ? null : sampleColor(UNDECIDED, name);
  const sum = [0, 0, 0];
  for (let b = 0; b < 3; b++) {
    const light = Math.min(1, (3 * counts[b]!) / decided), col = rgb(colorOfName(name[b]!));
    for (let i = 0; i < 3; i++) sum[i]! += light * BALANCE[i]! * linear(col[i]!);
  }
  return sum.map(gamma);
}

// The earlier grid, thinner and fainter each frame: [radius in dots, how far toward white].
const GRID_LINE: Record<number, [number, number]> = { 1: [2, 0.65], 2: [1, 0.35] };

function panel(size: number, mode: "sample" | "additive", grid: number | null, line: [number, number] = [2, 0.65]): string {
  const px = new Uint8Array(w * h * 4), cell = new Int32Array(w * h).fill(-1);
  for (let p = 0; p < w * h; p++) {
    const node = nodes[p];
    if (!node) continue;
    const bk = Math.floor(node.k / size), bl = Math.floor(node.l / size);
    // One start per cell: the node at its corner (so each cell's start is one of its four children's).
    const rgbv = mode === "sample" ? sampleColor(sampleOf(bk, bl, size), node.name)
      : additive(binCounts(bk, bl, size), node.name);
    if (grid) cell[p] = Math.floor(node.k / grid) * 4096 + Math.floor(node.l / grid);
    if (!rgbv) continue;
    px[4 * p] = rgbv[0]!; px[4 * p + 1] = rgbv[1]!; px[4 * p + 2] = rgbv[2]!; px[4 * p + 3] = 255;
  }
  // The earlier grid: dots next to a different earlier cell, lightened.
  if (grid) {
    const [r, toWhite] = line;
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const p = j * w + i, id = cell[p]!;
      if (id < 0) continue;
      let edge = false;
      for (let dj = -r; dj <= r && !edge; dj++) for (let di = -r; di <= r && !edge; di++) {
        const ii = i + di, jj = j + dj;
        if (ii < 0 || jj < 0 || ii >= w || jj >= h) continue;
        const o = cell[jj * w + ii]!;
        if (o >= 0 && o !== id) edge = true;
      }
      if (edge) for (let c = 0; c < 3; c++) px[4 * p + c] = Math.round(px[4 * p + c]! * (1 - toWhite) + 255 * toWhite);
    }
  }
  return dataUrl({ width: w, height: h, channels: 4, data: px });
}

const out: string[] = [];
const small = { size: FONT.small, fill: INK_SOFT } as const;
FRAMES.forEach(({ size, mode }, n) => {
  const col = n % COLS, row = Math.floor(n / COLS);
  const left = margin.left + col * (width + gap) + (COLS === 3 && LAYOUT !== "3" ? (360 - margin.left - margin.right - 3 * width - 2 * gap) / 2 : 0);
  const top = margin.top + row * (height + rowGap);
  const X = (x: number) => left + (x / 0.5) * width, Y = (y: number) => top + (1 - y / S3) * height;
  const id = `clip-${col}-${row}`, d = domainPath(X, Y, width / 0.5);
  if (mode === "placeholder") {
    out.push(`<path d="${d}"${attrs({ fill: "#f1f0ec", stroke: INK_SOFT, "stroke-width": STROKE.outline, "stroke-dasharray": "2 1.5" })}/>`);
    out.push(label(X(0.2), Y(S3 * 0.45), "\\text{higher-res mix}", { anchor: "middle", ...small }));
    out.push(label(X(0.2), Y(S3 * 0.45) + 9, "\\text{(to come)}", { anchor: "middle", ...small }));
    return;
  }
  out.push(`<defs><clipPath id="${id}"><path d="${d}"/></clipPath></defs>`);
  const line = mode === "sample" ? GRID_LINE[n] : undefined;
  const href = panel(size, mode, line ? 2 * size : null, line);
  out.push(`<image${attrs({ x: left, y: top, width, height, preserveAspectRatio: "none", "clip-path": `url(#${id})`, href })}/>`);
  out.push(`<path d="${d}"${attrs({ fill: "none", stroke: INK, "stroke-width": STROKE.outline, "stroke-linejoin": "round" })}/>`);
  if (n === 0) {
    out.push(label(X(0) - 3, Y(0) + 8, "E", { anchor: "end", ...small }));
    out.push(label(X(0.5) + 2, Y(0) + 8, "B", small));
    out.push(label(X(0) - 3, Y(S3) + 3, "L", { anchor: "end", ...small }));
  }
});
if (LAYOUT === "3") {
  const path = process.argv.find((a) => a.startsWith("--big="))?.split("=")[1];
  if (!path) throw new Error("--layout=3 needs --big=<png>");
  const top = margin.top, bh = 2 * height + rowGap, bw = bh * (0.5 / S3);
  const left = margin.left + 3 * width + 2 * gap + bigGap;
  const X = (x: number) => left + (x / 0.5) * bw, Y = (y: number) => top + (1 - y / S3) * bh;
  const href = `data:image/png;base64,${readFileSync(path).toString("base64")}`;
  out.push(`<image${attrs({ x: left, y: top, width: bw, height: bh, preserveAspectRatio: "none", href })}/>`);
  out.push(`<path d="${domainPath(X, Y, bw / 0.5)}"${attrs({ fill: "none", stroke: INK, "stroke-width": STROKE.outline, "stroke-linejoin": "round" })}/>`);
}
void INK;

const W = COLS === 5 ? margin.left + 5 * width + 4 * gap + margin.right : 360;
const H = margin.top + ROWS * height + (ROWS - 1) * rowGap + margin.bottom;
await writeFigure(LAYOUT === "row" ? "escape-refine" : `escape-refine-${LAYOUT}`, svgDocument(W, H, out.join("\n")));
await done();
