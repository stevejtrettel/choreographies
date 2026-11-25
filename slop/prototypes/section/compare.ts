// Switching Levi-Civita (the survey's integrator) vs the global Lemaître regularization, on the
// section (NOTES.md §7). Run: node slop/prototypes/section/compare.ts [--crossings=2000]
// For each start: three runs (switching 1e-12, Lemaître 1e-12, switching 1e-13 as a baseline for
// what tolerance alone changes); the largest difference of the section points over the first k
// crossings; and the frequency summary of each run.

import { IVAN, sectionRun, type Integrator, type SectionPoint } from "./core.ts";
import { analyze } from "./frequency.ts";

const crossings = Number(process.argv.find((a) => a.startsWith("--crossings="))?.slice(12) ?? 2000);
const only = process.argv.find((a) => a.startsWith("--only="))?.slice(7).split(",").map(Number); // case numbers, from 0
const CASES: { label: string; x: number; y: number }[] = [
  { label: "collinear torus, middle", x: 0.07, y: 0 },
  { label: "collinear torus, near edge", x: 0.0495, y: 0 },
  { label: "H1 (Ivan)", ...IVAN.H1 },
  { label: "H2 (Ivan)", ...IVAN.H2 },
  { label: "off-axis torus", x: 0.071, y: 0.012 },
  { label: "near H2, x+1e-4 (wanders)", x: IVAN.H2.x + 1e-4, y: IVAN.H2.y },
  { label: "fuzzy band", x: 0.075, y: 0.028 },
  { label: "escapes (earlier run)", x: 0.081, y: 0.016 },
];

/** max over the first k crossings of the largest coordinate difference. */
function maxDiff(a: SectionPoint[], b: SectionPoint[], k: number): number {
  let d = 0;
  for (let i = 0; i < Math.min(k + 1, a.length, b.length); i++) for (let j = 0; j < 4; j++) d = Math.max(d, Math.abs(a[i]![j]! - b[i]![j]!));
  return d;
}
const e = (v: number | null, d = 1) => (v === null ? "—" : v.toExponential(d));
const f = (v: number | null) => (v === null ? "   —   " : v.toFixed(7));

for (const c of CASES.filter((_, i) => !only || only.includes(i))) {
  const runs: [string, Integrator, number][] = [["switching 1e-12", "switching", 1e-12], ["Lemaître 1e-12", "lemaitre", 1e-12], ["switching 1e-13", "switching", 1e-13]];
  const out = runs.map(([label, integ, tol]) => ({ label, r: sectionRun(c.x, c.y, crossings, { tol, integrator: integ }) }));
  console.log(`\n${c.label}: start (${c.x.toFixed(9)}, ${c.y.toFixed(9)})`);
  for (const { label, r } of out) {
    const a = analyze(r.points);
    console.log(`  ${label.padEnd(16)} ${String(r.points.length - 1).padStart(5)} crossings (${r.stopped.padEnd(7)} ${r.seconds.toFixed(1).padStart(5)} s)  ν_in ${f(a.nuIn)}  ν_tr ${f(a.nuTr)}  drift 10^${a.diffusion === null ? "—" : a.diffusion.toFixed(1)}`);
  }
  const [S, L, S13] = out.map((o) => o.r.points);
  const ks = [1, 10, 100, 1000, 3000, crossings].filter((k, i, v) => k <= crossings && v.indexOf(k) === i);
  console.log(`  max |Δ| over the first k crossings:   k = ${ks.join(", ")}`);
  console.log(`    switching vs Lemaître (1e-12)       ${ks.map((k) => e(maxDiff(S!, L!, k))).join(", ")}`);
  console.log(`    switching 1e-12 vs 1e-13 (baseline) ${ks.map((k) => e(maxDiff(S!, S13!, k))).join(", ")}`);
}
