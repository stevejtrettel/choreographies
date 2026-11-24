// Pack a survey's starts for the demo's map (NOTES.md §2): one file per scene, starts.bin.
//   node slop/prototypes/section-demo/pack.ts <scene>
// Layout (little-endian):
//   Int32 N, Int32 0 (padding)
//   Float64 [x, y] × N                       the starts' true positions
//   Int32 [returns, fate, crossings, id] × N  fate: 0 stable, 1 collision, 2 escape, 3 other
//   Int32 index × (nx·ny)                     the scene's lattice, row-major from the bottom-left
//                                             (j outer, i inner): the start shown in each cell, or −1
// A survey may mix resolutions (a coarse grid, a fine patch, a line): each start covers a block of
// `size` × `size` lattice cells around it, coarse starts first, so finer ones overwrite them.

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { SCENES } from "./scenes/index.ts";

interface Row { x: number; y: number; id: number; returns: number; fate: number; crossings: number; size: number }
const FATE: Record<string, number> = { returns: 0, collision: 1, escape: 2 };
const fate = (s: unknown) => FATE[s as string] ?? 3;
const root = new URL("../../../output/", import.meta.url).pathname;

/** Per scene: the survey's results file, where to write, and how a result row reads (null: skip it). */
const SURVEYS: Record<string, { results: string; out: string; row: (r: Record<string, unknown>) => Row | null }> = {
  eight: {
    results: "eight-section/survey/eight/results.jsonl",
    out: "eight-section/survey/demo/starts.bin",
    // grid (0.005) and fine (0.0025) together fill the 0.0025 lattice: one cell each.
    row: (r) => (r.phase === "grid" || r.phase === "fine"
      ? { x: r.x as number, y: r.y as number, id: r.id as number, returns: r.iterates as number, fate: fate(r.stopped), crossings: r.passages as number, size: 1 }
      : null),
  },
  island: {
    results: "section/survey/island/results.jsonl",
    out: "section/survey/demo/starts.bin",
    // lattice 0.000125: grid (0.0005) covers 4 × 4 cells, fine (0.00025) 2 × 2, the line y = 0 (0.000125) 1.
    // One return = one crossing, so returns = crossings.
    row: (r) => {
      const size = { grid: 4, fine: 2, line: 1 }[r.phase as string];
      return size ? { x: r.x as number, y: r.y as number, id: r.id as number, returns: r.crossings as number, fate: fate(r.stopped), crossings: r.crossings as number, size } : null;
    },
  },
};

const key = process.argv[2] ?? "eight", scene = SCENES[key], survey = SURVEYS[key];
if (!scene || !survey) throw new Error(`unknown scene ${key}`);
const G = scene.grid;
const rows: Row[] = [];
for (const line of readFileSync(root + survey.results, "utf8").split("\n")) {
  const r = line ? survey.row(JSON.parse(line)) : null;
  if (r) rows.push(r);
}
rows.sort((a, b) => b.size - a.size); // coarse first: finer starts overwrite their cells

const N = rows.length, index = new Int32Array(G.nx * G.ny).fill(-1);
let outside = 0;
rows.forEach((r, k) => {
  const ci = Math.round((r.x - G.x0) / G.step), cj = Math.round((r.y - G.y0) / G.step), lo = -Math.floor(r.size / 2);
  if (ci < 0 || ci >= G.nx || cj < 0 || cj >= G.ny) { outside++; return; }
  for (let dj = lo; dj < lo + r.size; dj++) for (let di = lo; di < lo + r.size; di++) {
    const i = ci + di, j = cj + dj;
    if (i >= 0 && i < G.nx && j >= 0 && j < G.ny) index[j * G.nx + i] = k;
  }
});

const buf = new ArrayBuffer(8 + 16 * N + 16 * N + 4 * G.nx * G.ny);
new Int32Array(buf, 0, 2).set([N, 0]);
const xy = new Float64Array(buf, 8, 2 * N), info = new Int32Array(buf, 8 + 16 * N, 4 * N);
rows.forEach((r, k) => { xy.set([r.x, r.y], 2 * k); info.set([r.returns, r.fate, r.crossings, r.id], 4 * k); });
new Int32Array(buf, 8 + 32 * N, G.nx * G.ny).set(index);
mkdirSync(dirname(root + survey.out), { recursive: true });
writeFileSync(root + survey.out, new Uint8Array(buf));
const empty = index.reduce((s, v) => s + (v < 0 ? 1 : 0), 0);
console.log(`${key}: ${N} starts (${outside} outside the lattice), ${G.nx}×${G.ny} lattice, ${empty} empty cells → output/${survey.out} (${(buf.byteLength / 1024).toFixed(0)} KB)`);
