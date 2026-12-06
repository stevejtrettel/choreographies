// Cylinder sets on the disc of shapes for several mass ratios (a full-page figure for the paper's
// §7): one row per mass ratio, one column per k. The disc is the escape engine's (slop/census-disc.ts,
// the Lambert equal-area disk of the mass-weighted shape sphere), so these pictures line up point for
// point with the escape maps at the same masses.
//
// Data: the equal-mass census (data/census/, folded into the Anosova domain) for 1:1:1; the
// refinement censuses in output/refine/<run>/ (not in git; docs/plans/eleven-near-euler-run.md)
// for the others. Runs with m1 = m2 cover the lower half disc and are mirrored (v → −v swaps
// bodies 1 and 2).
//
// Colour: the hue of the body in the middle at syzygy k, by mass: the lightest blue, the second
// lightest green, the heaviest orange (equal masses in body order); a pale or a deep shade that
// changes across every border (the "checker" parity of lib/word-color.ts). Borders where words first
// differ at letter j, fainter for larger j. Pale gray: no trusted word (starts left out next to a
// binary collision, or trusted to fewer than k letters).
//
//   node figures/mass-discs.ts [--k=2,4,8] [--runs=disc-221,disc-1121,disc-112,disc-124] [--no-equal] [--name=mass-discs]

import { readFileSync } from "node:fs";

import { foldTriangle, type Fold } from "../src/index.ts";
import { discState } from "../slop/census-disc.ts";
import { readAll } from "../slop/refine-store.ts";
import { Census } from "./lib/census.ts";
import { dataUrl } from "./lib/raster.ts";
import { done, writeFigure } from "./lib/render.ts";
import { FONT, glow, INK, INK_SOFT, TEXT_WIDTH } from "./lib/style.ts";
import { attrs, label, svgDocument } from "./lib/svg.ts";
import { parity, treeColor } from "./lib/word-color.ts";

const args = process.argv.slice(2);
const option = (name: string, fallback: string) => args.find((s) => s.startsWith(`--${name}=`))?.split("=")[1] ?? fallback;
const KS = option("k", "2,4,8").split(",").map(Number);
const RUNS = option("runs", "disc-221,disc-1121,disc-112,disc-124").split(",");

// Layout, in points.
const LEFT = 50, GAP = 8, TOP = 14, ROW_GAP = 8, KEY = 22;
const D = Math.min(96, (TEXT_WIDTH - LEFT - (KS.length - 1) * GAP) / KS.length);
const x0 = LEFT + (TEXT_WIDTH - LEFT - (KS.length * D + (KS.length - 1) * GAP)) / 2;
const DOT = 72 / 600, N = Math.round(D / DOT), R = Math.SQRT2;
const BLANK = [236, 235, 230];

/** A disc of N × N dots: the word at each dot, as an index into `words` (−1: none). */
interface WordGrid { words: string[]; at: Int32Array; masses: number[] }

const toUV = (i: number, j: number): [number, number] => [((i + 0.5) / N) * 2 * R - R, R - ((j + 0.5) / N) * 2 * R];
const inside = (u: number, v: number) => u * u + v * v < 2;

/** 1:1:1 from the census: each dot's triangle folded into the Anosova domain, its word renamed back. */
function censusGrid(): WordGrid {
  const census = new Census(), words: string[] = [], index = new Map<string, number>(), at = new Int32Array(N * N).fill(-1);
  const fold: Fold = { x: 0, y: 0, perm: [0, 1, 2], mirrored: false }, y = new Float64Array(12);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const [u, v] = toUV(i, j);
    if (!inside(u, v) || (u === 0 && v === 0)) continue;
    discState(u, v, [1, 1, 1], y);
    foldTriangle(y.subarray(0, 6), fold);
    const w = census.wordIndex(Math.max(0, fold.x), fold.y, 6);
    if (w < 0) continue;
    const word = [...census.words[w]!].map((c) => String(fold.perm[Number(c) - 1]! + 1)).join("");
    let k = index.get(word);
    if (k === undefined) { k = words.length; words.push(word); index.set(word, k); }
    at[j * N + i] = k;
  }
  return { words, at, masses: [1, 1, 1] };
}

/** A refinement run: each start paints the square of its level, coarse first; small gaps closed. */
function runGrid(name: string): WordGrid {
  const c = JSON.parse(readFileSync(new URL(`../output/refine/${name}/config.json`, import.meta.url), "utf8"));
  const hK = c.h0 / 2 ** c.levels, half = c.masses[0] === c.masses[1];
  const words: string[] = [], index = new Map<string, number>(), at = new Int32Array(N * N).fill(-1);
  const id = (word: string) => { let k = index.get(word); if (k === undefined) { k = words.length; words.push(word); index.set(word, k); } return k; };
  const swap = (w: string) => [...w].map((ch) => (ch === "1" ? "2" : ch === "2" ? "1" : ch)).join("");
  const paint = (u: number, v: number, h: number, k: number) => {
    const i0 = Math.max(0, Math.round(((u - h / 2 + R) / (2 * R)) * N)), i1 = Math.min(N - 1, Math.round(((u + h / 2 + R) / (2 * R)) * N) - 1);
    const j0 = Math.max(0, Math.round(((R - v - h / 2) / (2 * R)) * N)), j1 = Math.min(N - 1, Math.round(((R - v + h / 2) / (2 * R)) * N) - 1);
    const ic = Math.min(N - 1, Math.max(0, Math.floor(((u + R) / (2 * R)) * N))), jc = Math.min(N - 1, Math.max(0, Math.floor(((R - v) / (2 * R)) * N)));
    if (i1 < i0 || j1 < j0) { at[jc * N + ic] = k; return; } // smaller than a dot: the dot it falls in
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) at[j * N + i] = k;
  };
  const lines = readAll(name).sort((a, b) => a.k - b.k);
  for (const l of lines) {
    const u = c.window[0] + l.I * hK, v = c.window[1] + l.J * hK, h = c.h0 / 2 ** l.k, w = (l.r === 0 ? "" : "~") + l.w;
    paint(u, v, h, id(w));
    if (half) paint(u, -v, h, id((w.startsWith("~") ? "~" : "") + swap(w.replace("~", ""))));
  }
  // Close gaps of a dot or two (the mirror line, rounding between squares); wider blanks stay blank.
  for (let pass = 0; pass < 2; pass++) {
    const copy = Int32Array.from(at);
    for (let j = 1; j < N - 1; j++) for (let i = 1; i < N - 1; i++) {
      const p = j * N + i;
      if (copy[p]! >= 0 || !inside(...toUV(i, j))) continue;
      for (const q of [p - 1, p + 1, p - N, p + N]) if (copy[q]! >= 0) { at[p] = copy[q]!; break; }
    }
  }
  return { words, at, masses: c.masses };
}

/** Each body's color name (1 blue, 2 orange, 3 green) by mass rank: lightest blue, then green, then orange. */
function hues(m: number[]): number[] {
  const order = [0, 1, 2].sort((a, b) => m[a]! - m[b]! || a - b), name = [0, 0, 0];
  [1, 3, 2].forEach((c, r) => { name[order[r]!] = c; });
  return name;
}

// --color=tree: the first letter picks the hue family (by mass, as above); letters 2 … K each make
// one binary choice (the next body in the cycle 1 → 2 → 3 or the previous one; a repeat counts half),
// and these choices, read as an address in the tree of words, move the colour within the family:
// odd choices shift the hue, even ones the lightness, each as a binary fraction. So sets that split
// early differ much in colour, sets that split late a little, and every border is a change of colour.
// --color=last (default): the hue of letter K, pale or deep by parity.
const COLOR = option("color", "last");
function image(g: WordGrid, K: number): string {
  const name = hues(g.masses), px = new Uint8Array(N * N * 4);
  const trusted = (w: string) => !w.startsWith("~");
  const word = (p: number) => { const k = g.at[p]!; return k < 0 ? null : g.words[k]!.replace("~", ""); };
  const fills = new Map<string, number[]>();
  for (let p = 0; p < N * N; p++) {
    const [u, v] = toUV(p % N, Math.floor(p / N));
    if (!inside(u, v)) continue;
    const w = word(p);
    let col = BLANK;
    if (w !== null && w.length >= K) {
      const key = w.slice(0, K);
      col = fills.get(key) ?? (COLOR === "tree" ? [...treeColor(key, K, (body) => name[body - 1]!)] : glow(name[Number(key[K - 1]) - 1]!, parity(key, K) === 0 ? 0.88 : 0.58));
      fills.set(key, col);
    }
    px[4 * p] = col[0]!; px[4 * p + 1] = col[1]!; px[4 * p + 2] = col[2]!; px[4 * p + 3] = 255;
  }
  // Borders: a dot whose right or lower neighbour's word first differs at letter j ≤ K is inked.
  const ink = [26, 26, 26];
  for (let j = 0; j < N - 1; j++) for (let i = 0; i < N - 1; i++) {
    const p = j * N + i, a = word(p);
    if (a === null || a.length < 1) continue;
    let first = Infinity;
    for (const q of [p + 1, p + N]) {
      const b = word(q);
      if (b === null) continue;
      const n = Math.min(a.length, b.length, K);
      for (let t = 0; t < n; t++) if (a[t] !== b[t]) { first = Math.min(first, t + 1); break; }
    }
    if (first === Infinity) continue;
    const alpha = 0.9 * 0.72 ** (first - 1);
    for (let c = 0; c < 3; c++) px[4 * p + c] = Math.round(px[4 * p + c]! * (1 - alpha) + ink[c]! * alpha);
  }
  void trusted;
  return dataUrl({ width: N, height: N, channels: 4, data: px });
}

// --no-equal: leave out the 1:1:1 row; --name=…: the output file (default mass-discs).
const ROWS: [string, () => WordGrid][] = [...(args.includes("--no-equal") ? [] : [["1:1:1", censusGrid] as [string, () => WordGrid]]), ...RUNS.map((r): [string, () => WordGrid] => [r, () => runGrid(r)])];
const out: string[] = [];
const rowTop = (r: number) => TOP + r * (D + ROW_GAP);
KS.forEach((K, c) => out.push(label(x0 + c * (D + GAP) + D / 2, TOP - 4, `k = ${K}`, { anchor: "middle", size: FONT.label })));
ROWS.forEach(([, make], r) => {
  const g = make(), top = rowTop(r);
  console.log(`row ${r}: ${g.masses.join(":")}, ${g.words.length} words`);
  KS.forEach((K, c) => {
    const left = x0 + c * (D + GAP), id = `md-${r}-${c}`, cx = left + D / 2, cy = top + D / 2;
    out.push(`<defs><clipPath id="${id}"><circle${attrs({ cx, cy, r: D / 2 })}/></clipPath></defs>`);
    out.push(`<image${attrs({ x: left, y: top, width: D, height: D, preserveAspectRatio: "none", "clip-path": `url(#${id})`, href: image(g, K) })}/>`);
    out.push(`<circle${attrs({ cx, cy, r: D / 2, fill: "none", stroke: INK, "stroke-width": 0.6 })}/>`);
  });
  out.push(label(LEFT - 4, top + D / 2 + 3, g.masses.join(" : "), { anchor: "end", size: FONT.small, fill: INK }));
});
// The key: the three hues by mass.
const keyY = rowTop(ROWS.length) + 4;
[[1, "lightest"], [3, "second lightest"], [2, "heaviest"]].forEach(([name, text], i) => {
  const x = x0 + 30 + i * 100;
  out.push(`<rect${attrs({ x, y: keyY, width: 9, height: 9, fill: `rgb(${glow(name as number, 0.58).join(",")})`, stroke: INK_SOFT, "stroke-width": 0.3 })}/>`);
  out.push(label(x + 13, keyY + 7.5, `\\text{${text}}`, { size: FONT.small, fill: INK_SOFT }));
});

const H = keyY + KEY - 4;
await writeFigure(option("name", "mass-discs"), svgDocument(TEXT_WIDTH, H, out.join("\n")));
await done();
