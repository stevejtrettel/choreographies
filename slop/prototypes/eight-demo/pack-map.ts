// Pack Simó's picture (NOTES.md §3) from the `eight` survey into one small file for the demo:
// the 𝒞₂ starts on the 0.0025 lattice of his fig. 2 window, ẋ₃ = 0.35 + 0.0025 i (i ≤ 440),
// ẏ₃ = 0.95 + 0.0025 j (j ≤ 200): the survey's grid and fine phases together.
//   node slop/prototypes/eight-demo/pack-map.ts
// Writes output/eight-section/survey/demo/map.bin (served at /eight-section/demo/map.bin):
// Float32, two per cell, row-major from the bottom-left (j outer, i inner):
//   [iterates survived (0…5000), chaos log10 |Δν| or NaN].
// And map-ids.bin: Int32 per cell (same order), the survey id of the start, so its saved section
// points (orbits/<id>.bin, kept when ≥ 50 iterates) can be fetched.
// And map-fate.bin: Int32 pairs per cell, [collinear passages completed, fate] with fate
// 0 = survived all 30 000, 1 = collision (a pair < 1e-6), 2 = escape (a pair > 10), 3 = other.

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

export const GRID = { x0: 0.35, y0: 0.95, step: 0.0025, nx: 441, ny: 201 };
const src = "output/eight-section/survey/eight/results.jsonl";
const out = "output/eight-section/survey/demo";

const cells = new Float32Array(2 * GRID.nx * GRID.ny).fill(NaN);
const ids = new Int32Array(GRID.nx * GRID.ny).fill(-1);
const fate = new Int32Array(2 * GRID.nx * GRID.ny).fill(-1);
const FATE: Record<string, number> = { returns: 0, collision: 1, escape: 2 };
let n = 0;
for (const line of readFileSync(src, "utf8").split("\n")) {
  if (!line) continue;
  const r = JSON.parse(line);
  if (r.phase !== "grid" && r.phase !== "fine") continue;
  const i = Math.round((r.x - GRID.x0) / GRID.step), j = Math.round((r.y - GRID.y0) / GRID.step);
  if (i < 0 || i >= GRID.nx || j < 0 || j >= GRID.ny || Math.abs(GRID.x0 + i * GRID.step - r.x) > 1e-9) continue;
  const k = 2 * (j * GRID.nx + i);
  ids[k / 2] = r.id;
  fate[k] = r.passages; fate[k + 1] = FATE[r.stopped] ?? 3;
  cells[k] = r.iterates;
  cells[k + 1] = r.stopped === "returns" && typeof r.diffusion === "number" ? r.diffusion : NaN;
  n++;
}
const missing = cells.filter((_, k) => k % 2 === 0).reduce((s, v) => s + (Number.isNaN(v) ? 1 : 0), 0);
mkdirSync(out, { recursive: true });
writeFileSync(`${out}/map.bin`, cells);
writeFileSync(`${out}/map-ids.bin`, ids);
writeFileSync(`${out}/map-fate.bin`, fate);
console.log(`${n} starts packed, ${missing} cells missing → ${out}/map.bin (${(cells.byteLength / 1024).toFixed(0)} KB)`);
