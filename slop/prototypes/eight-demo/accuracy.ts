// Accuracy of the live integration (NOTES.md §4): RegularizedStepper, tol 1e-12, as LiveOrbit and
// the survey. For a few starts over 5000 map iterates: energy and angular-momentum drift, and how
// far the section points move when the tolerance is tightened to 1e-14.
//   node slop/prototypes/eight-demo/accuracy.ts
import { RegularizedStepper } from "../../../src/index.ts";
import { SIMO, SIMO_DATA, sectionRun, startState, system } from "../eight-section/core.ts";

const starts = [{ name: "E", ...SIMO.E }, { name: "data 1", ...SIMO_DATA[0]! }, { name: "data 3", ...SIMO_DATA[2]! }, { name: "data 5", ...SIMO_DATA[4]! }];
for (const s of starts) {
  const y0 = startState(s.x, s.y), st = new RegularizedStepper(system, { rtol: 1e-12, atol: 1e-12 });
  st.reset(0, y0);
  const E0 = system.energy(y0.subarray(0, 6), y0.subarray(6)), T = 5000 * SIMO.E.period;
  let dE = 0, dc = 0;
  while (st.t < T && st.step(T) === "ok") { const q = st.y.subarray(0, 6), v = st.y.subarray(6); dE = Math.max(dE, Math.abs(system.energy(q, v) - E0)); dc = Math.max(dc, Math.abs(system.angularMomentum(q, v))); }
  const a = sectionRun(s.x, s.y, 30000).points, b = sectionRun(s.x, s.y, 30000, { tol: 1e-14 }).points;
  const n = Math.min(a.length, b.length), d = (k: number) => Math.max(...a[k]!.map((v, i) => Math.abs(v - b[k]![i]!)));
  let first = -1; for (let k = 0; k < n; k++) if (d(k) > 1e-6) { first = k; break; }
  console.log(`${s.name.padEnd(7)} |ΔE| ${dE.toExponential(1)}  |c| ${dc.toExponential(1)}  point diff (1e-12 vs 1e-14): iterate 100 ${d(100).toExponential(1)}, 1000 ${d(1000).toExponential(1)}, ${n - 1} ${d(n - 1).toExponential(1)}; > 1e-6 from iterate ${first < 0 ? "never" : first}`);
}
