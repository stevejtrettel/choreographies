// The cylinder set 11 near E (the paper's Fig. 9): the thin wedge of the Anosova domain along its
// left edge x = 0 (the isosceles triangles r12 = r13) whose free fall has syzygy word 11…, stretched
// across the edge. It reaches from E up to a tip on the edge at y ≈ 0.18.
//
// Data: the refinement censuses `eleven` (x up to 3e-4, the whole edge) and `eleven-near`
// (x 1e-7 to 1e-5, y 0.15 to 0.2) in output/refine/ (not in git; docs/plans/eleven-near-euler-run.md).
// Each start paints the cell of its level, finer over coarser; starts trusted to fewer than K letters
// are left out. Within about 1e-7 of the edge double precision cannot follow the near-collision
// that follows (docs/plans/eleven-near-euler-run.md), so the grid's column nearest the edge is mostly
// untrusted: each row's gap at the edge takes the nearest trusted start in that row (eleven-near
// confirms this for y from 0.15 to 0.2).
//
// Colour: the "tree" colouring of lib/word-color.ts from letter 3, as on the domain in Fig. 5; borders
// where words first differ at letter j, the border of 11 (j = 2) heaviest.
//
//   node figures/eleven-zoom.ts [--k=5] [--xmax=1.2e-4] [--ymax=0.2]

import { readFileSync } from "node:fs";

import { readAll } from "../slop/refine-store.ts";
import { dataUrl } from "./lib/raster.ts";
import { done, writeFigure } from "./lib/render.ts";
import { FONT, INK, INK_SOFT, STROKE, TEXT_WIDTH } from "./lib/style.ts";
import { attrs, label, svgDocument } from "./lib/svg.ts";
import { treeColor } from "./lib/word-color.ts";

const args = process.argv.slice(2);
const option = (name: string, fallback: string) => args.find((s) => s.startsWith(`--${name}=`))?.split("=")[1] ?? fallback;
const K = Number(option("k", "5")), XMAX = Number(option("xmax", "1.2e-4")), YMAX = Number(option("ymax", "0.2"));

// Layout, in points.
const LEFT = 34, RIGHT = 10, TOP = 8, BOTTOM = 30, PH = 200;
const PW = TEXT_WIDTH - LEFT - RIGHT;
const DOT = 72 / 600, NX = Math.round(PW / DOT), NY = Math.round(PH / DOT);
const PAPER_NAME = ["", "2", "3", "1"]; // census body → paper name

// The word at each dot, as an index into `words` (−1: none).
const words: string[] = [], index = new Map<string, number>(), at = new Int32Array(NX * NY).fill(-1);
for (const name of ["eleven", "eleven-near"]) {
  const c = JSON.parse(readFileSync(new URL(`../output/refine/${name}/config.json`, import.meta.url), "utf8"));
  const hK = c.h0 / 2 ** c.levels;
  for (const l of readAll(name).sort((a, b) => a.k - b.k)) {
    if (l.w.length < K) continue;
    const x = c.window[0] + l.I * hK, y = c.window[1] + l.J * hK, h = c.h0 / 2 ** l.k;
    if (x - h / 2 > XMAX || y - h / 2 > YMAX) continue;
    const word = [...l.w].map((ch) => PAPER_NAME[Number(ch)]).join("");
    let k = index.get(word);
    if (k === undefined) { k = words.length; words.push(word); index.set(word, k); }
    const i0 = Math.max(0, Math.round(((x - h / 2) / XMAX) * NX)), i1 = Math.min(NX - 1, Math.round(((x + h / 2) / XMAX) * NX) - 1);
    const jc = Math.floor((1 - y / YMAX) * NY), dj = Math.max(0, Math.round((h / 2 / YMAX) * NY));
    for (let j = Math.max(0, jc - dj); j <= Math.min(NY - 1, jc + dj); j++) for (let i = i0; i <= i1; i++) at[j * NX + i] = k;
  }
}
// Gaps: each dot without a word takes the nearest one in its row, then (rows the starts missed) in its column.
for (let j = 0; j < NY; j++) {
  let last = -1;
  for (let i = NX - 1; i >= 0; i--) { const p = j * NX + i; if (at[p]! >= 0) last = at[p]!; else if (last >= 0) at[p] = last; }
  last = -1;
  for (let i = 0; i < NX; i++) { const p = j * NX + i; if (at[p]! >= 0) last = at[p]!; else if (last >= 0) at[p] = last; }
}
for (let i = 0; i < NX; i++) for (let j = 1; j < NY; j++) if (at[j * NX + i]! < 0) at[j * NX + i] = at[(j - 1) * NX + i]!;

// Fill and borders.
const px = new Uint8Array(NX * NY * 4), fills = new Map<string, readonly number[]>();
const word = (p: number) => (at[p]! < 0 ? null : words[at[p]!]!);
for (let p = 0; p < NX * NY; p++) {
  const w = word(p);
  const key = w === null ? "" : w.slice(0, K);
  let col = fills.get(key);
  if (!col) { col = w === null ? [236, 235, 230] : treeColor(key, K, undefined, 3); fills.set(key, col); }
  px[4 * p] = col[0]!; px[4 * p + 1] = col[1]!; px[4 * p + 2] = col[2]!; px[4 * p + 3] = 255;
}
for (let j = 0; j < NY - 1; j++) for (let i = 0; i < NX - 1; i++) {
  const p = j * NX + i, a = word(p);
  if (a === null) continue;
  let first = Infinity;
  for (const q of [p + 1, p + NX]) {
    const b = word(q);
    if (b === null) continue;
    for (let t = 0; t < K; t++) if (a[t] !== b[t]) { first = Math.min(first, t + 1); break; }
  }
  if (first === Infinity) continue;
  const alpha = first <= 2 ? 1 : 0.8 * 0.7 ** (first - 3), r = first <= 2 ? 2 : 0; // the border of 11 is thicker
  for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) {
    const ii = i + di, jj = j + dj;
    if (ii < 0 || jj < 0 || ii >= NX || jj >= NY) continue;
    const o = 4 * (jj * NX + ii);
    for (let c = 0; c < 3; c++) px[o + c] = Math.round(px[o + c]! * (1 - alpha) + 26 * alpha);
  }
}

const out: string[] = [];
const X = (x: number) => LEFT + (x / XMAX) * PW, Y = (y: number) => TOP + (1 - y / YMAX) * PH;
out.push(`<image${attrs({ x: LEFT, y: TOP, width: PW, height: PH, preserveAspectRatio: "none", href: dataUrl({ width: NX, height: NY, channels: 4, data: px }) })}/>`);
out.push(`<rect${attrs({ x: LEFT, y: TOP, width: PW, height: PH, fill: "none", stroke: INK, "stroke-width": STROKE.outline })}/>`);
// Ticks.
const small = { size: FONT.small, fill: INK_SOFT } as const;
for (let t = 0; t <= XMAX * 1.0001; t += 2e-5) {
  out.push(`<line${attrs({ x1: X(t), y1: Y(0), x2: X(t), y2: Y(0) + 3, stroke: INK_SOFT, "stroke-width": STROKE.hair })}/>`);
  const m = Math.round(t / 1e-5);
  out.push(label(X(t), Y(0) + 11, m === 0 ? "0" : `${m}·10^{−5}`, { anchor: "middle", ...small }));
}
for (let t = 0; t <= YMAX * 1.0001; t += 0.05) {
  out.push(`<line${attrs({ x1: X(0) - 3, y1: Y(t), x2: X(0), y2: Y(t), stroke: INK_SOFT, "stroke-width": STROKE.hair })}/>`);
  out.push(label(X(0) - 5, Y(t) + 2.5, t === 0 ? "0" : t.toFixed(2), { anchor: "end", ...small }));
}
out.push(label(LEFT + PW / 2, Y(0) + 24, "x", { anchor: "middle", size: FONT.label }));
out.push(label(LEFT - 26, TOP + PH / 2, "y", { anchor: "middle", size: FONT.label }));
out.push(label(X(0) + 3, Y(0) - 4, "E", { ...small }));
// The words of the two sets.
out.push(label(X(3e-5), Y(0.06), "11", { anchor: "middle", size: FONT.label, halo: true }));
out.push(label(X(9.5e-5), Y(0.12), "13", { anchor: "middle", size: FONT.label, halo: true }));

await writeFigure("eleven-zoom", svgDocument(TEXT_WIDTH, TOP + PH + BOTTOM, out.join("\n")));
await done();
