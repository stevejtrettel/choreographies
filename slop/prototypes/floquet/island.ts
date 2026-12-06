// The exact (Floquet) stability of the 2:3:4 island's stable-looking periodic brake orbits
// (periodic-newton NOTES §15–16): Lemaître monodromy (floquet/variational.ts), traceTest with 4
// trivial multipliers, after refineBrakeOrbit (which barely moves them). Starts and periods from
// perturb-window-K22.json (output of perturb.ts; the copy on the Desktop, output/ not in git).
//   node slop/prototypes/floquet/island.ts [tol …]   (PERTURB=<json> for another copy; default 1e-13; the run used 1e-11 … 1e-14)
// (Run 2026-12-06; was scratch exact9r.ts.)
import { readFileSync } from "node:fs";
import { freeFallStart, NBodySystem, refineBrakeOrbit } from "../../../src/index.ts";
import { monodromyLemaitre, traceTest } from "./variational.ts";
const d = JSON.parse(readFileSync(process.env.PERTURB ?? "/Users/stevejtrettel/Desktop/choreographies/output/searches-2026-11-25/periodic-newton/perturb-window-K22.json", "utf8"));
const sys = new NBodySystem({ masses: [3, 4, 2] }), E = -(9 ** (5 / 3)) / 2;
const want: [number, number, number][] = [[1,0.077004,0],[22,0.077836,0.026086],
  [14,0.076711,0.015264],[15,0.075939,0.039304],[15,0.077969,0.030737],[16,0.069323,0.010790],[19,0.067499,0.016176],
  [19,0.081007,0.008454],[21,0.069232,0.004204],[21,0.073695,0],[21,0.085355,0.001483],
  [21,0.091211,0.018070],[16,0.083569,0.004831],[11,0.069454,0.017493]];
const tols = process.argv.slice(2).map(Number); if (!tols.length) tols.push(1e-13);
for (const [k, x, y] of want) {
  const o = d.rows.find((r: any) => r.k === k && Math.abs(r.x - x) < 2e-6 && Math.abs(r.y - y) < 2e-6);
  if (!o) { console.log(`k=${k} (${x}, ${y}): not found`); continue; }
  const R = refineBrakeOrbit(sys, { x: o.x, y: Math.abs(o.y) < 1e-9 ? 0 : o.y, tau: o.period / 2 } as any, { energy: E, target: 1e-13, maxIterations: 8 });
  console.log(`   refined: moved ${Math.hypot(R.x - o.x, R.y - o.y).toExponential(1)}, τ by ${(2 * R.tau - o.period).toExponential(1)}, residual ${R.residual.toExponential(1)} ${R.converged ? "" : "(not converged)"}`);
  o.x = R.x; o.y = R.y; o.period = 2 * R.tau;
  for (const tol of tols) {
    const t0 = performance.now();
    try {
      const L = monodromyLemaitre(sys, freeFallStart(sys, o.x, o.y, E).y0, o.period, tol), tt = traceTest(L.M, 4);
      const T = tt.T ? tt.T.map((t: number) => t.toFixed(7)).join(", ") : "complex";
      console.log(`k=${String(k).padStart(2)} (${o.x.toFixed(6)}, ${o.y.toFixed(6)}) tol ${tol}  T = ${T}  ${tt.stable ? "STABLE" : "unstable"}  closure ${L.closure.toExponential(1)}  ${((performance.now() - t0) / 1000).toFixed(0)} s`);
    } catch (e) { console.log(`k=${k} (${x}, ${y}) tol ${tol}: failed ${(e as Error).message}`); }
  }
}
