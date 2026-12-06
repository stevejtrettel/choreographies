// The cylinder sets of the first few syzygies, one panel for each k, with their
// words written in: on the disc of triangle shapes (the pictures of the paper's
// §6, continued), or with `domain` on the Anosova domain (the paper's Fig. 5:
// --k=3,4,7).
//
//   node figures/cylinder-discs.ts [domain] [checker | gray | syzygy | last | family | tree | none] [--k=1,2,3,4] [--columns=2] [--size=100] [--names=4: words only up to this k, on domains] [--tree-from=3: with tree, the letter that picks the family]
//
// The coloring (see lib/word-color.ts):
//   checker  the hue is the body in the middle at syzygy k, in a pale or a deep
//            shade that changes across every border, so neighboring sets always
//            look different (default)
//   syzygy   the same hue, with a brightness that varies within a set: where the
//            middle body is between the other two (needs data/syzygy-map/)
//   gray     no hue: grays, sets that touch always in different ones (a map coloring)
//   last     the hue alone
//   family   the hue of the first letter throughout, shaded by the later ones
//   tree     the hue family of the first letter; every later letter moves the colour a little
//   none     lines and words only

import { readFileSync } from "node:fs";

import { readAll } from "../slop/refine-store.ts";
import { Census } from "./lib/census.ts";
import { dataUrl } from "./lib/raster.ts";
import { done, writeFigure } from "./lib/render.ts";
import { ThreeBodyShape } from "../src/index.ts";
import { drawDisc, drawDomain, paperSphere, rimLabels, setDiscProjection, type RegionColors } from "./lib/shape-disc.ts";
import { colorOfName, FAINT, FONT, glow, INK, INK_SOFT, PAPER, PAPER_NAME, RULE, STROKE, TEXT_WIDTH } from "./lib/style.ts";
import { attrs, label, n, svgDocument } from "./lib/svg.ts";
import { SyzygyMap } from "./lib/syzygy-map.ts";
import { RATIO_DEEP, syzygyFill, wordFill, type Coloring } from "./lib/word-color.ts";

const args = process.argv.slice(2);
const option = (name: string, fallback: string): string => args.find((s) => s.startsWith(`--${name}=`))?.split("=")[1] ?? fallback;
const PASTEL = args.includes("pastel");
const GRAY = args.includes("gray") || PASTEL;
const COLORING: Coloring | "gray" = GRAY ? "gray" : (["syzygy", "last", "family", "tree", "none"] as const).find((c) => args.includes(c)) ?? "checker";
// "gray": no hue (the body colors mean bodies elsewhere in the paper); sets that touch get different grays.
const GRAYS = [[247, 246, 242], [222, 220, 212], [200, 198, 189], [235, 233, 227]] as const;
// "pastel": the same map coloring as gray, in soft colors that carry no meaning (kept clear of the
// blue, orange and green that name the bodies).
const PASTELS = [[246, 226, 179], [214, 200, 232], [244, 201, 207], [196, 222, 226], [231, 222, 205], [225, 236, 196]] as const;
const DOMAIN = args.includes("domain");
const KS = option("k", DOMAIN ? "3,4,7" : "1,2,3,4").split(",").map(Number);
const COLUMNS = Number(option("columns", DOMAIN ? String(KS.length) : "2"));

// A panel is a cell: the disc (or the domain) with room around it for the rim's names.
const RIM = DOMAIN ? 10 : 14, TITLE = 11, GAP = 8, KEY = COLORING === "syzygy" ? 44 : 0;
// --size=… caps the disc's diameter (the domain's width), in points; the panels are then centered.
const fullCell = (TEXT_WIDTH - (COLUMNS - 1) * GAP) / COLUMNS;
const cell = Math.min(fullCell, Number(option("size", "1e9")) + 2 * RIM), diameter = cell - 2 * RIM;
// The magnifier at E1 on the k = 2 disc (the last panel): radius in points (its content scales with
// it), and where it sits: off the rim, INSET_ANGLE above the horizontal through the disc's center.
const INSET = !DOMAIN && KS.includes(2) && (PASTEL || COLORING !== "gray") && COLORING !== "syzygy";
const INSET_R = 36, INSET_ANGLE = 0, INSET_OFF = diameter / 2 + INSET_R + 10;
// Room to the right of the last panel for it.
const EXTRA = INSET ? Math.max(0, INSET_OFF * Math.cos(INSET_ANGLE) + INSET_R - diameter / 2 - RIM) : 0;
const x0 = (TEXT_WIDTH - (COLUMNS * cell + (COLUMNS - 1) * GAP) - EXTRA) / 2;
const cellHeight = DOMAIN ? diameter * Math.sqrt(3) + 2 * RIM : cell;
const rows = Math.ceil(KS.length / COLUMNS);
const W = TEXT_WIDTH, H = rows * (TITLE + cellHeight) + (rows - 1) * GAP + KEY;

const INSET_Y = 70, INSET_X = 62500; // points per unit of y (inward) and of x (across): x stretched about 660×
setDiscProjection(option("proj", "area") as "ortho" | "area"); // the paper draws every disc equal-area
const census = new Census();
const syzygyMap = COLORING === "syzygy" ? new SyzygyMap() : null;
let previous: RegionColors | null = null;
let previousWords: { depth: number; colors: Map<string, number> } | null = null;
const out: string[] = [];
KS.forEach((k, i) => {
  const left = x0 + (i % COLUMNS) * (cell + GAP) + RIM, top = Math.floor(i / COLUMNS) * (TITLE + cellHeight + GAP) + TITLE + RIM;
  out.push(...(DOMAIN ? drawDomain : drawDisc)(census, {
    left, top, diameter, depth: k,
    fill: COLORING === "gray" ? () => null : COLORING === "syzygy" ? syzygyFill(syzygyMap!, k) : wordFill(COLORING, k, Number(option("tree-from", "1"))),
    ...(GRAY ? { mapColors: PASTEL ? PASTELS : GRAYS, balanceColors: PASTEL } : {}),
    ...(PASTEL ? { inheritColors: previous, onColors: (colors: RegionColors) => { previous = colors; } } : {}),
    ...(PASTEL && !DOMAIN ? { inheritWordColors: previousWords, onWordColors: (colors: Map<string, number>) => { previousWords = { depth: k, colors }; } } : {}),
    // Words are written in while most sets have room for theirs: up to five letters (every set, on domains).
    labelLetters: (DOMAIN ? k <= Number(option("names", "8")) : k <= 5) ? k : 0, labelSize: k <= 2 ? FONT.label : k === 3 ? FONT.small : FONT.tiny,
    labelEvery: DOMAIN,
    thinnest: 0.2,
    // On domains (whose sets all begin 13), borders thin from the first split on, so their age shows.
    ...(DOMAIN ? { lineWidth: (j: number) => Math.max(0.14, 0.95 * 0.66 ** (j - 3)) } : {}),
  }));
  if (INSET && k === 2) out.push(...elevenInset(left, top, diameter, PASTEL ? pastelOf(previousWords!.colors) : wordFill(COLORING as Coloring, k)));
  // E1 lifted clear of the magnifier's wedge on the k = 2 disc.
  if (!DOMAIN) out.push(...rimLabels(left, top, diameter, FONT.tiny, true, INSET && k === 2 ? { E_1: [-1.5, -4.5] } : {}));
  out.push(label(left + diameter / 2, top - RIM - 1.5, `k = ${k}`, { anchor: "middle", size: FONT.label }));
});

// A magnifier at E1 on the k = 2 disc: the set 11, a thin sliver along the radius to E1 (between 13
// and 12), widest at the rim. The census does not resolve it (one pixel at its finest zoom); the
// magnifier shows it from the refinement censuses `eleven`, `eleven-near` and `eleven-tip` (output/refine/, not in
// git; docs/plans/eleven-near-euler-run.md), stretched across the radius. Near E1 the radius is the
// Anosova domain's left edge x = 0 and the rim its bottom y = 0: inward is y, across is x (the 13
// side; the 12 side is its mirror image, bodies 2 and 3 swapped).

/** The first two letters (paper names) at (x, y) near E, x ≥ 0: from the start nearest in x, among those within a band of y. */
function elevenData(band: number): (x: number, y: number) => string | null {
  const PAPER2 = ["", "2", "3", "1"], bins = new Map<number, { x: number[]; w: string[] }>();
  for (const name of ["eleven", "eleven-near", "eleven-tip"]) {
    const c = JSON.parse(readFileSync(new URL(`../output/refine/${name}/config.json`, import.meta.url), "utf8"));
    const hK = c.h0 / 2 ** c.levels;
    for (const l of readAll(name)) {
      if (l.w.length < 2) continue;
      const x = c.window[0] + l.I * hK, y = c.window[1] + l.J * hK;
      if (x > 4e-4 || y > 0.25) continue;
      const b = Math.floor(y / band);
      let bin = bins.get(b);
      if (!bin) bins.set(b, (bin = { x: [], w: [] }));
      bin.x.push(x); bin.w.push(PAPER2[Number(l.w[0])]! + PAPER2[Number(l.w[1])]!);
    }
  }
  const sorted = new Map<number, { x: Float64Array; w: string[] }>();
  for (const [b, bin] of bins) {
    const order = bin.x.map((_, i) => i).sort((i, j) => bin.x[i]! - bin.x[j]!);
    sorted.set(b, { x: Float64Array.from(order, (i) => bin.x[i]!), w: order.map((i) => bin.w[i]!) });
  }
  return (x, y) => {
    const bin = sorted.get(Math.floor(y / band));
    if (!bin) return null;
    let lo = 0, hi = bin.x.length - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (bin.x[m]! < x) lo = m; else hi = m; }
    return Math.abs(bin.x[lo]! - x) <= Math.abs(bin.x[hi]! - x) ? bin.w[lo]! : bin.w[hi]!;
  };
}

/** The pastel of each two-letter word on the k = 2 disc; 11 (too thin to be in the disc's picture) a color 12 and 13 do not have. */
function pastelOf(colors: Map<string, number>): (word: string) => readonly number[] | null {
  const taken = new Set([colors.get("12"), colors.get("13")]);
  const eleven = [...PASTELS.keys()].find((i) => !taken.has(i))!;
  return (word) => PASTELS[word === "11" ? eleven : colors.get(word) ?? 0]!;
}

function elevenInset(left: number, top: number, diameter: number, fill: (word: string) => readonly number[] | null): string[] {
  const o: string[] = [], R0 = diameter / 2, cx = left + R0, cy = top + R0;
  const e1 = new ThreeBodyShape([1, 1, 1]).specialPoints().euler.find((e) => PAPER_NAME[e.middle] === 1)!;
  const [X, Y] = paperSphere(e1.s), len = Math.hypot(X, Y);
  const ur = [X / len, -Y / len], ut = [-Y / len, -X / len]; // outward, and along the rim toward B13 (page)
  const px = cx + R0 * ur[0]!, py = cy + R0 * ur[1]!;
  // The magnifier: beyond the rim, to the right of the disc.
  const R = INSET_R, f = R / 15, C = [cx + INSET_OFF * Math.cos(INSET_ANGLE), cy - INSET_OFF * Math.sin(INSET_ANGLE)];
  const dx = C[0]! - px, dy = C[1]! - py, d = Math.hypot(dx, dy), a = Math.asin(R / d), t = Math.sqrt(d * d - R * R), th = Math.atan2(dy, dx);
  const tan = (s: number) => `${n(px + t * Math.cos(th + s * a))},${n(py + t * Math.sin(th + s * a))}`;
  o.push(`<polygon points="${n(px)},${n(py)} ${tan(1)} ${tan(-1)}"${attrs({ fill: FAINT, "fill-opacity": 0.8, stroke: RULE, "stroke-width": STROKE.hair, "stroke-linejoin": "round" })}/>`);
  // Inside: E1 a little out from the center, the rim a straight line through it.
  const id = "eleven-inset", P = [C[0]! + 3.5 * f * ur[0]!, C[1]! + 3.5 * f * ur[1]!];
  const at = (r: number, s: number) => `${n(P[0]! + r * ur[0]! + s * ut[0]!)},${n(P[1]! + r * ur[1]! + s * ut[1]!)}`;
  // The picture, at 600 dpi: each dot's two letters, mirrored on the 12 side; borders inked.
  const DOT = 72 / 600, N = Math.ceil((2 * R) / DOT), word = elevenData(DOT / (f * INSET_Y));
  const swap = (w: string) => w.replace(/[23]/g, (ch) => (ch === "2" ? "3" : "2"));
  const words: (string | null)[] = new Array(N * N).fill(null);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const qx = C[0]! - R + (i + 0.5) * DOT - P[0]!, qy = C[1]! - R + (j + 0.5) * DOT - P[1]!;
    const r = -(qx * ur[0]! + qy * ur[1]!), s = qx * ut[0]! + qy * ut[1]!;
    if (r < 0) continue; // beyond the rim
    // Past the refinement runs' windows the word is 13 (on the domain every two-letter word is 13 but 11).
    const w = word(Math.abs(s) / (f * INSET_X), r / (f * INSET_Y)) ?? "13";
    words[j * N + i] = w === null ? null : s >= 0 ? w : swap(w);
  }
  const px4 = new Uint8Array(N * N * 4), paper = [255, 255, 255];
  for (let p = 0; p < N * N; p++) {
    const col = words[p] === null ? paper : fill(words[p]!) ?? paper;
    px4[4 * p] = col[0]!; px4[4 * p + 1] = col[1]!; px4[4 * p + 2] = col[2]!; px4[4 * p + 3] = 255;
  }
  for (let j = 0; j < N - 1; j++) for (let i = 0; i < N - 1; i++) {
    const p = j * N + i, w = words[p];
    if (w === null || (words[p + 1] === w || words[p + 1] === null) && (words[p + N] === w || words[p + N] === null)) continue;
    for (const q of [p, p + 1, p + N, p + N + 1]) for (let c = 0; c < 3; c++) px4[4 * q + c] = 26;
  }
  o.push(`<defs><clipPath id="${id}"><circle${attrs({ cx: C[0], cy: C[1], r: R })}/></clipPath></defs><g clip-path="url(#${id})">`);
  o.push(`<circle${attrs({ cx: C[0], cy: C[1], r: R, fill: PAPER })}/>`);
  o.push(`<image${attrs({ x: C[0]! - R, y: C[1]! - R, width: N * DOT, height: N * DOT, preserveAspectRatio: "none", href: dataUrl({ width: N, height: N, channels: 4, data: px4 }) })}/>`);
  o.push(`<line${attrs({ x1: P[0]! - 2 * R * ut[0]!, y1: P[1]! - 2 * R * ut[1]!, x2: P[0]! + 2 * R * ut[0]!, y2: P[1]! + 2 * R * ut[1]!, stroke: colorOfName(1), "stroke-width": 1.4 })}/>`);
  o.push(`</g>`);
  o.push(`<circle${attrs({ cx: C[0], cy: C[1], r: R, fill: "none", stroke: RULE, "stroke-width": STROKE.guide })}/>`);
  // Its word, inside the magnifier on the 12 side, with a leader to the sliver.
  const [lx, ly] = at(-8 * f, -0.8 * f).split(",").map(Number) as [number, number];
  const [wx, wy] = at(-9 * f, -7.5 * f).split(",").map(Number) as [number, number];
  o.push(`<line${attrs({ x1: lx, y1: ly, x2: wx, y2: wy - 1.5, stroke: INK, "stroke-width": 0.3 })}/>`);
  o.push(label(wx, wy + 2, "11", { size: FONT.tiny, fill: INK, anchor: "middle", halo: true }));
  return o;
}

// The key to the "syzygy" coloring: one bar per middle body, deep to pale, over a
// shared scale of ρ (where the middle body is between the other two).
if (COLORING === "syzygy") {
  const BAR = 150, x0 = (W - BAR) / 2, top = H - KEY + 6, low = Math.log10(RATIO_DEEP), high = Math.log10(0.5);
  const hex = (c: readonly number[]) => "#" + c.map((v) => v.toString(16).padStart(2, "0")).join("");
  [1, 2, 3].forEach((name, i) => {
    const stops = Array.from({ length: 11 }, (_, s) => `<stop offset="${s / 10}" stop-color="${hex(glow(name, s / 10))}"/>`).join("");
    out.push(`<defs><linearGradient id="key${name}">${stops}</linearGradient></defs>`);
    out.push(`<rect${attrs({ x: x0, y: top + i * 6.5, width: BAR, height: 5.5, fill: `url(#key${name})` })}/>`);
    out.push(label(x0 - 4, top + i * 6.5 + 4.9, `${name}`, { anchor: "end", size: FONT.tiny, fill: INK_SOFT }));
  });
  out.push(label(x0 - 13, top + 11.4, "\\text{middle body}", { anchor: "end", size: FONT.small, fill: INK_SOFT }));
  const ticks: [number, string][] = [[low, `≤10^{${low}}`], [-3, "10^{−3}"], [-2, "10^{−2}"], [-1, "10^{−1}"], [high, "1/2"]];
  for (const [value, text] of ticks) {
    const x = x0 + ((value - low) / (high - low)) * BAR, y = top + 3 * 6.5;
    out.push(`<line${attrs({ x1: x, y1: y, x2: x, y2: y + 2.5, stroke: INK_SOFT, "stroke-width": 0.4 })}/>`);
    out.push(label(x, y + 9.5, text.replace("-", "−"), { anchor: "middle", size: FONT.tiny, fill: INK_SOFT }));
  }
  out.push(label(x0 + BAR + 8, top + 11.4, "ρ", { size: FONT.label, fill: INK_SOFT }));
}

await writeFigure(`cylinder-${DOMAIN ? "domains" : "discs"}-${KS.join("")}-${PASTEL ? "pastel" : COLORING}`, svgDocument(W, H, out.join("\n")));
await done();
