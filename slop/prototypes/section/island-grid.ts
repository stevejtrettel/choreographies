// The spread of the main frequency on the nested island grids (stable story, "The whole island",
// 2026-12-08). Same measurement as island-spread.ts, on the grid of spacing h (gridStarts in
// figures/lib/island-mask.ts: x = 0.036 + h i, y = 0.0005 + h j, black, pink, or hidden by the marker at P),
// skipping every start already recorded at any spacing (island-spread.ts's files, and grid-*/ here), and
// saving more per start so later questions need no rerun.
//
// Each start: sectionRun to N maxima of I (tol 1e-12). If it escapes: its kind, n, and the first 2 000
// section points. Otherwise, for each window length W in 2 000, 5 000, 10 000 (slid W/8 at a time), and each
// plane (z₁, ż₁), (z₂, ż₂): in each window subtract the means, u_k = z + i ż, and take the tallest peak of
// |S(ν)| (mainFrequency in frequency.ts). Saved: every window's ν (nu[W] = [plane 1 list, plane 2 list]),
// spread[W] = log10 of the larger of the two planes' standard deviations, and the first 2 000 section points.
// Points: base64 of a Float64Array, little-endian, [z₁, z₂, ż₁, ż₂] per point.
//
//   node slop/prototypes/section/island-grid.ts <part> <parts> <h> [N=100000] [new]
//   → output/section/spread/grid-<h>/part-<part>.jsonl, one line per start.
// With "new": also skip every start that lies on the grid of spacing 2h (decided from the coordinates, not
// from files), so a machine without the coarser results runs only this spacing's new points.

import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync } from "node:fs";
import { sectionRun } from "../../../src/sections/brake-342.ts";
import { gridStarts } from "../../../figures/lib/island-mask.ts";
import { mainFrequency } from "./frequency.ts";

const [part, parts, h] = process.argv.slice(2, 5).map(Number) as [number, number, number];
const N = Number(process.argv[5] ?? 100000), NEW_ONLY = process.argv[6] === "new";
const onCoarser = (x: number, y: number) => {
  const i = (x - 0.036) / (2 * h), j = (y - 0.0005) / (2 * h);
  return Math.abs(i - Math.round(i)) < 1e-6 && Math.abs(j - Math.round(j)) < 1e-6;
};
const ROOT = new URL("../../../", import.meta.url).pathname;
const BASE = ROOT + "output/section/spread", OUT = `${BASE}/grid-${h}`;
mkdirSync(OUT, { recursive: true });

// Every start already recorded, at any spacing.
const done = new Set<string>();
const readAll = (dir: string) => { if (!existsSync(dir)) return;
  for (const f of readdirSync(dir)) {
    if (f.startsWith("grid-")) { readAll(`${dir}/${f}`); continue; }
    if (!f.endsWith(".jsonl")) continue;
    for (const l of readFileSync(`${dir}/${f}`, "utf8").split("\n")) { if (!l) continue; const r = JSON.parse(l); if (!r.err) done.add(`${+r.x.toFixed(6)},${+r.y.toFixed(6)}`); }
  } };
readAll(BASE);
const starts = gridStarts(h, ROOT + "docs/stable-story/figures/island-fates.png").filter((s) => !done.has(`${s.x},${s.y}`) && !(NEW_ONLY && onCoarser(s.x, s.y)));
if (part === 0) console.log(`h ${h}: ${starts.length} starts to run (${done.size} already recorded)`);

function rate(P: number[][], i: number, j: number) {
  const n = P.length, a = new Float64Array(n), b = new Float64Array(n);
  for (let k = 0; k < n; k++) { a[k] = P[k]![i]!; b[k] = P[k]![j]!; }
  for (const v of [a, b]) { const m = v.reduce((s, x) => s + x, 0) / n; for (let k = 0; k < n; k++) v[k] = v[k]! - m; }
  return mainFrequency(a, b);
}
const sd = (v: number[]) => { const m = v.reduce((s, x) => s + x, 0) / v.length; return Math.sqrt(v.reduce((s, x) => s + (x - m) ** 2, 0) / v.length); };
const pack = (P: number[][]) => { const f = new Float64Array(P.length * 4); P.forEach((p, k) => { for (let c = 0; c < 4; c++) f[4 * k + c] = p[c]!; }); return Buffer.from(f.buffer).toString("base64"); };

starts.forEach((s, idx) => {
  if (idx % parts !== part) return;
  try {
    const r = sectionRun(s.x, s.y, N, { tol: 1e-12 }), n = r.points.length - 1, pts = pack(r.points.slice(0, 2000));
    if (r.stopped === "escape") { appendFileSync(`${OUT}/part-${part}.jsonl`, JSON.stringify({ ...s, n, stopped: r.stopped, pts }) + "\n"); return; }
    const nu: Record<number, number[][]> = {}, spread: Record<number, number> = {};
    for (const W of [2000, 5000, 10000]) {
      nu[W] = [[0, 2], [1, 3]].map(([i, j]) => { const v: number[] = []; for (let a = 0; a + W <= r.points.length; a += W / 8) v.push(rate(r.points.slice(a, a + W), i!, j!)); return v; });
      spread[W] = Math.log10(Math.max(sd(nu[W]![0]!), sd(nu[W]![1]!)));
    }
    appendFileSync(`${OUT}/part-${part}.jsonl`, JSON.stringify({ ...s, n, stopped: r.stopped, spread, nu, pts }) + "\n");
  } catch (e) {
    appendFileSync(`${OUT}/part-${part}.jsonl`, JSON.stringify({ ...s, err: String(e).slice(0, 80) }) + "\n");
  }
});
