// The boundary curves of the syzygy coloring, for the art piece (docs/plans/syzygy-art.md).
//
//   node slop/art-curves.ts [--zoom=6] [--letters=17]
//
// Reads the committed map data (data/census/: tiles, words) and writes data/art/:
//   points.bin    float32 points of every polyline in turn, in triangle coordinates (x, y, x, y, …)
//   lines.bin     int32 × 5 per polyline: point count, split letter, kind (0 a word boundary,
//                 1 a trust boundary, 2 the frame: the edge of the region or of the excluded
//                 collision disk), and the word indices on its left and right (−1: none)
//   curves.json   the header: zoom, pixel, letters, number of polylines
//
// 1. The tiles at one zoom are a grid of word labels over the triangle.
// 2. Between side-by-side (or stacked) pixels with different labels lies a unit edge on
//    the pixel boundary, tagged with its split letter s: the first number of letters at
//    which the coloring separates the two (§1 of the plan).
// 3. Unit edges are joined at pixel corners into polylines, which end at junctions (3 or
//    more edges) and where s changes.
// 4. Each polyline is relaxed (staircases smoothed, ends fixed) and simplified; frame
//    polylines are put on the exact edges of the region.

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { inflateSync } from "node:zlib";

const zoomArg = process.argv.find((a) => a.startsWith("--zoom="));
const ROOT = new URL("../data/", import.meta.url);
const D = JSON.parse(readFileSync(new URL("census/datasets.json", ROOT), "utf8")) as { S: number; tile: number; maxZoom: number };
const Z = zoomArg ? Number(zoomArg.slice(7)) : D.maxZoom;
const M = JSON.parse(readFileSync(new URL("census/tiles.json", ROOT), "utf8")) as Record<string, string[]>;
const W = JSON.parse(readFileSync(new URL("census/words.json", ROOT), "utf8")) as { reasons: string[]; words: [string, number, number][] };
const LETTERS = 25, EXCLUDE = 0.05;
const MAX_SPLIT = Number(process.argv.find((a) => a.startsWith("--letters="))?.slice(10) ?? 17); // curves for up to this many letters
const S = D.S, T = D.tile, p = S / T / 2 ** Z;
const cols = Math.ceil(0.5 / p) + 1, rows = T * 2 ** Z;
const t0 = performance.now();
const ms = () => `${((performance.now() - t0) / 1000).toFixed(1)} s`;

// --- 1. The label grid: word index per pixel, −1 for none. (Our tiles are RGB with filter 0 on every row.)
const label = new Int32Array(cols * rows).fill(-1);
function readTile(file: URL): Uint8Array {
  const b = readFileSync(file), idat: Buffer[] = [];
  for (let o = 8; o < b.length;) { const n = b.readUInt32BE(o), type = b.toString("ascii", o + 4, o + 8); if (type === "IDAT") idat.push(b.subarray(o + 8, o + 8 + n)); o += 12 + n; }
  return inflateSync(Buffer.concat(idat));
}
for (const key of M[String(Z)] ?? []) {
  const [tx, ty] = key.split("_").map(Number) as [number, number];
  if (tx * T >= cols) continue;
  const raw = readTile(new URL(`census/tiles/${Z}/${key}.png`, ROOT));
  for (let r = 0; r < T; r++) {
    const o = r * (1 + 3 * T) + 1, row = ty * T + r;
    for (let c = 0; c < T; c++) {
      const col = tx * T + c;
      if (col >= cols) break;
      const v = (raw[o + 3 * c]! << 16) | (raw[o + 3 * c + 1]! << 8) | raw[o + 3 * c + 2]!;
      if (v !== 0) label[row * cols + col] = (v & 0x3ffff) - 1;
    }
  }
}
console.log(`grid ${cols} × ${rows} at zoom ${Z} (pixel ${p.toPrecision(3)}): read in ${ms()}`);

// --- 2. Split letters, cached per pair of words.
const trusted = W.words.map(([w, r]) => (r === 0 ? LETTERS : w.length));
const splitCache = new Map<number, number>();
const NEVER = 99;
function split(a: number, b: number): number {
  if (a > b) { const t = a; a = b; b = t; }
  const key = a * 262144 + b;
  let s = splitCache.get(key);
  if (s !== undefined) return s;
  const wa = W.words[a]![0], wb = W.words[b]![0], ta = trusted[a]!, tb = trusted[b]!, m = Math.min(ta, tb);
  s = NEVER;
  for (let i = 0; i < m; i++) if (wa[i] !== wb[i]) { s = i + 1; break; }
  if (s === NEVER && ta !== tb) s = -(m + 1); // a trust boundary (negative marks the kind)
  splitCache.set(key, s);
  return s;
}

// Unit edges: corners are vertices, id = row·(cols + 1) + col of the corner.
const V = cols + 1;
const e0: number[] = [], e1: number[] = [], es: number[] = [], ekind: number[] = [], eL: number[] = [], eR: number[] = [];
function edge(a: number, b: number, from: number, to: number): void {
  // a on the left of from → to, b on the right.
  let s: number, kind: number;
  if (a < 0 || b < 0) { s = 0; kind = 2; }
  else { const t = split(a, b); if (t === NEVER || Math.abs(t) > MAX_SPLIT) return; s = Math.abs(t); kind = t < 0 ? 1 : 0; }
  e0.push(from); e1.push(to); es.push(s); ekind.push(kind); eL.push(a); eR.push(b);
}
for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
  const a = label[r * cols + c]!;
  // The pixel to the right: the edge runs down the shared side (left of travel is a? going down, left is east).
  if (c + 1 < cols) { const b = label[r * cols + c + 1]!; if (a !== b) edge(b, a, r * V + c + 1, (r + 1) * V + c + 1); }
  // The pixel below: the edge runs left to right along the shared side (left of travel is up: a).
  if (r + 1 < rows) { const b = label[(r + 1) * cols + c]!; if (a !== b) edge(a, b, (r + 1) * V + c, (r + 1) * V + c + 1); }
}
const NE = e0.length;
console.log(`${NE} unit edges in ${ms()}`);

// --- 3. Chain into polylines, level by level. An s-curve runs through a corner where it
// is the only continuation among the edges of split ≤ s; deeper curves ending on it
// don't break it (their ends are attached to it in step 4).
const adj = new Map<number, number[]>();
for (let i = 0; i < NE; i++) for (const v of [e0[i]!, e1[i]!]) { const l = adj.get(v); if (l) l.push(i); else adj.set(v, [i]); }
const used = new Uint8Array(NE);
/** The edges at v of split ≤ s. */
const upTo = (v: number, s: number) => adj.get(v)!.filter((e) => es[e]! <= s);
/** Whether an s-curve of kind k, arriving at v by edge e, continues: then the next edge, else −1. */
function next(v: number, e: number): number {
  const l = upTo(v, es[e]!);
  if (l.length !== 2) return -1;
  const f = l[0] === e ? l[1]! : l[0]!;
  return es[f] === es[e] && ekind[f] === ekind[e] && !used[f] ? f : -1;
}
const lines: { verts: number[]; s: number; kind: number; L: number; R: number }[] = [];
function trace(start: number, first: number): void {
  const verts = [start], forward = e0[first] === start;
  let v = start, e = first;
  for (;;) {
    used[e] = 1;
    v = e0[e] === v ? e1[e]! : e0[e]!;
    verts.push(v);
    if (v === start) break;
    const f = next(v, e);
    if (f < 0) break;
    e = f;
  }
  lines.push({ verts, s: es[first]!, kind: ekind[first]!, L: forward ? eL[first]! : eR[first]!, R: forward ? eR[first]! : eL[first]! });
}
const order = [...Array(NE).keys()].sort((a, b) => es[a]! - es[b]!);
// Start at corners where the curve can't continue backwards, then pick up closed loops.
for (const e of order) {
  if (used[e]) continue;
  for (const v of [e0[e]!, e1[e]!]) {
    if (used[e]) break;
    const l = upTo(v, es[e]!);
    const other = l.length === 2 ? (l[0] === e ? l[1]! : l[0]!) : -1;
    if (l.length !== 2 || es[other] !== es[e] || ekind[other] !== ekind[e]) trace(v, e);
  }
}
for (const e of order) if (!used[e]) trace(e0[e]!, e);
console.log(`${lines.length} polylines in ${ms()}`);

// --- 4. Smooth, coarse curves first: a corner's position is set by the first (coarsest)
// curve through it, so a deeper curve's ends sit exactly on the coarser curves it meets.
// The frame is put on the region's exact edges. Corners other curves end on are kept
// through the simplification.
const xy = (v: number): [number, number] => [(v % V) * p, S - Math.floor(v / V) * p];
function onFrame(x: number, y: number): [number, number] {
  // The nearest point of the region's edge: x = 0, y = 0, the arc (x + 1/2)² + y² = 1, or the excluded circle.
  const cand: [number, number][] = [[0, y], [x, 0]];
  const r = Math.hypot(x + 0.5, y) || 1; cand.push([-0.5 + (x + 0.5) / r, y / r]);
  const q = Math.hypot(x - 0.5, y) || 1; cand.push([0.5 + (EXCLUDE * (x - 0.5)) / q, (EXCLUDE * y) / q]);
  let best = cand[0]!, d = Infinity;
  for (const c of cand) { const dd = Math.hypot(c[0] - x, c[1] - y); if (dd < d) { d = dd; best = c; } }
  return best;
}
function simplify(P: [number, number][], keep: Uint8Array, tol: number): [number, number][] {
  if (P.length < 3) return P;
  keep[0] = keep[P.length - 1] = 1;
  const stack: [number, number][] = [[0, P.length - 1]];
  while (stack.length) {
    const [i, j] = stack.pop()!, [ax, ay] = P[i]!, [bx, by] = P[j]!, dx = bx - ax, dy = by - ay, n = Math.hypot(dx, dy) || 1;
    let far = -1, dmax = tol;
    for (let k = i + 1; k < j; k++) {
      const d = keep[k] ? Infinity : Math.abs((P[k]![0] - ax) * dy - (P[k]![1] - ay) * dx) / n;
      if (d > dmax) { dmax = d; far = k; }
    }
    if (far >= 0) { keep[far] = 1; stack.push([i, far], [far, j]); }
  }
  return P.filter((_, k) => keep[k]);
}
const RELAX = 6, SPECK = 3;
const placed = new Map<number, [number, number]>();
lines.sort((a, b) => a.s - b.s);
const out: number[] = [], meta: [number, number, number, number, number, number][] = [];
let specks = 0;
for (const line of lines) {
  const n = line.verts.length, closed = line.verts[0] === line.verts[n - 1];
  // A closed curve under SPECK pixels across is an isolated pixel or two of another word
  // (a band thinner than the grid, sampled), not a region: leave it out.
  if (closed) {
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const v of line.verts) { const [x, y] = xy(v); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    if (Math.max(x1 - x0, y1 - y0) < SPECK * p) { specks++; continue; }
  }
  let P = line.verts.map((v) => placed.get(v) ?? (line.kind === 2 ? onFrame(...xy(v)) : xy(v)));
  if (line.kind !== 2) {
    const fixed = line.verts.map((v, k) => placed.has(v) || (!closed && (k === 0 || k === n - 1)));
    for (let it = 0; it < RELAX; it++) {
      const Q = P.map((q) => [q[0], q[1]] as [number, number]);
      for (let k = 0; k < n; k++) {
        if (fixed[k]) continue;
        const a = k > 0 ? k - 1 : n - 2, b = k < n - 1 ? k + 1 : 1; // a closed curve wraps (its last point is its first)
        if (k === 0 || k === n - 1) { if (!closed) continue; }
        Q[k] = [(P[a]![0] + 2 * P[k]![0] + P[b]![0]) / 4, (P[a]![1] + 2 * P[k]![1] + P[b]![1]) / 4];
      }
      if (closed) Q[n - 1] = Q[0]!;
      P = Q;
    }
  }
  line.verts.forEach((v, k) => { if (!placed.has(v)) placed.set(v, P[k]!); });
  // Keep the corners other curves end on.
  const keep = new Uint8Array(n);
  line.verts.forEach((v, k) => { if (adj.get(v)!.length > 2) keep[k] = 1; });
  P = simplify(P, keep, 0.3 * p);
  meta.push([out.length / 2, P.length, line.s, line.kind, line.L, line.R]);
  for (const [x, y] of P) out.push(x, y);
}
const bySplit = new Map<number, number>();
for (const m of meta) bySplit.set(m[2], (bySplit.get(m[2]) ?? 0) + 1);
console.log(`${specks} specks left out; smoothed to ${out.length / 2} points in ${ms()}; polylines by split letter: ${[...bySplit].sort((a, b) => a[0] - b[0]).map(([s, n]) => `${s}:${n}`).join(" ")}`);

mkdirSync(new URL("art/", ROOT), { recursive: true });
writeFileSync(new URL("art/points.bin", ROOT), Buffer.from(Float32Array.from(out).buffer));
writeFileSync(new URL("art/lines.bin", ROOT), Buffer.from(Int32Array.from(meta.flatMap(([, n, sp, kind, l, r]) => [n, sp, kind, l, r])).buffer));
writeFileSync(new URL("art/curves.json", ROOT), JSON.stringify({ zoom: Z, pixel: p, letters: MAX_SPLIT, lines: meta.length }));
console.log(`wrote data/art/ (${(out.length * 4 / 2 ** 20).toFixed(1)} MB of points) in ${ms()}`);
