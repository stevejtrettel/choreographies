// Before a big island-grid.ts run on another machine: rerun six starts whose results are known from the
// Mac (grid-0.0005, 2026-12-08) and compare. Run alone (one process), about 3 minutes.
//
//   node slop/prototypes/section/check-grid.ts
//
// PASS needs: the four torus-like starts (spread10000 between 10^-9.4 and 10^-7.9 on the Mac) bound for
// 100 000 maxima with every spread within 0.3 decades of the Mac's; the chaotic one bound with
// spread10000 above 10^-6. The escaping one is printed but not judged: escape times of chaotic orbits are
// not reproducible from machine to machine (slop/prototypes/section/NOTES.md §11).

import { sectionRun } from "../../../src/sections/brake-342.ts";
import { mainFrequency } from "./frequency.ts";

const REF = [
  { x: 0.0765, y: 0.0025, spread: { 2000: -9.3528, 5000: -9.3629, 10000: -9.3843 }, kind: "torus" },
  { x: 0.0825, y: 0.0025, spread: { 2000: -8.2654, 5000: -8.5093, 10000: -8.5286 }, kind: "torus" },
  { x: 0.0705, y: 0.0025, spread: { 2000: -8.2651, 5000: -8.2767, 10000: -8.2970 }, kind: "torus" },
  { x: 0.0805, y: 0.001, spread: { 2000: -7.8754, 5000: -7.8871, 10000: -7.9075 }, kind: "torus" },
  { x: 0.0855, y: 0.0005, spread: { 2000: -4.8606, 5000: -4.8917, 10000: -4.9946 }, kind: "chaotic" },
  { x: 0.0665, y: 0.003, escapedAt: 91343, kind: "escape" },
] as const;

function rate(P: number[][], i: number, j: number) {
  const n = P.length, a = new Float64Array(n), b = new Float64Array(n);
  for (let k = 0; k < n; k++) { a[k] = P[k]![i]!; b[k] = P[k]![j]!; }
  for (const v of [a, b]) { const m = v.reduce((s, x) => s + x, 0) / n; for (let k = 0; k < n; k++) v[k] = v[k]! - m; }
  return mainFrequency(a, b);
}
const sd = (v: number[]) => { const m = v.reduce((s, x) => s + x, 0) / v.length; return Math.sqrt(v.reduce((s, x) => s + (x - m) ** 2, 0) / v.length); };

let pass = true;
for (const ref of REF) {
  const r = sectionRun(ref.x, ref.y, 100000, { tol: 1e-12 }), n = r.points.length - 1;
  if (ref.kind === "escape") { console.log(`(${ref.x}, ${ref.y}) escape check (not judged): Mac escaped at ${ref.escapedAt}; here ${r.stopped} at ${n}`); continue; }
  if (r.stopped === "escape") { console.log(`(${ref.x}, ${ref.y}) FAIL: escaped at ${n}, the Mac's did not`); pass = false; continue; }
  const sp: Record<number, number> = {};
  for (const W of [2000, 5000, 10000]) {
    const v = [[0, 2], [1, 3]].map(([i, j]) => { const u: number[] = []; for (let a = 0; a + W <= r.points.length; a += W / 8) u.push(rate(r.points.slice(a, a + W), i!, j!)); return u; });
    sp[W] = Math.log10(Math.max(sd(v[0]!), sd(v[1]!)));
  }
  let ok: boolean;
  if (ref.kind === "torus") ok = [2000, 5000, 10000].every((W) => Math.abs(sp[W]! - (ref.spread as Record<number, number>)[W]!) <= 0.3);
  else ok = sp[10000]! > -6;
  if (!ok) pass = false;
  console.log(`(${ref.x}, ${ref.y}) ${ref.kind}: here ${[2000, 5000, 10000].map((W) => sp[W]!.toFixed(2)).join(", ")}; Mac ${[2000, 5000, 10000].map((W) => (ref.spread as Record<number, number>)[W]!.toFixed(2)).join(", ")} ${ok ? "ok" : "FAIL"}`);
}
console.log(pass ? "PASS" : "FAIL");
