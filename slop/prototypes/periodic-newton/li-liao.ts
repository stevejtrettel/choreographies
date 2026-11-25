// Check against known orbits: Li & Liao's 30 equal-mass free-fall periodic orbits
// (li-liao-equal.json, 10 digits). For each: their start, and their period T converted to our
// units (positions scaled by λ to our energy, so times by λ^{3/2}). Find the return of their
// start nearest T/2, run our Newton at that k from their start, and compare.
//   node slop/prototypes/periodic-newton/li-liao.ts

import { readFileSync } from "node:fs";
import { freeFallStart } from "../../../src/ics/free-fall.ts";
import { BrakeProblem } from "./general.ts";

const P = new BrakeProblem([1, 1, 1]);
const { orbits } = JSON.parse(readFileSync(new URL("./li-liao-equal.json", import.meta.url), "utf8")) as { orbits: [string, number, number, number][] };

console.log("name  k   their half period   ours            moved by    |H|      steps");
for (const [name, x, y, T] of orbits) {
  const half = (T * freeFallStart(P.system, x, y, P.energy).scale ** 1.5) / 2;
  let line = `${name.padEnd(5)} `;
  try {
    // Returns of their start, up to a little past T/2.
    let times: number[] = [];
    for (let k = 1; ; k++) {
      times = P.returns(x, y, k).times;
      if (times[k - 1]! > half * 1.05) break;
    }
    const k = 1 + times.reduce((best, t, i) => (Math.abs(t - half) < Math.abs(times[best]! - half) ? i : best), 0);
    const r = P.newton(x, y, k);
    const ours = P.returns(r.x, r.y, k).times[k - 1]!;
    line += `${String(k).padStart(2)}   ${half.toFixed(8).padStart(14)}   ${ours.toFixed(8).padStart(14)}   ${Math.hypot(r.x - x, r.y - y).toExponential(1)}     ${r.residual.toExponential(0)}   ${r.iterates.length - 1}${r.converged ? "" : "  NOT CONVERGED"}`;
  } catch (err) {
    line += `failed: ${(err as Error).message}`;
  }
  console.log(line);
}
