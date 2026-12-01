// Phase 1 checks (NOTES.md §4): the Schubart orbit at masses where the literature says something.
// Masses in Hietarinta–Mikkola's order (m1, m0, m2) = (left, MIDDLE, right); ours are [m1, m2, m3]
// with m3 = C the middle body, so [m1, m2, m0]. Schubart's orbit = the collinear brake orbit with the
// shortest period (HM: "the periodic orbit which has the shortest period"). Period: the half period
// if the orbit is at rest again at its own start (a = b), else twice it (rest at a, at b, back at a).
//   node slop/prototypes/mass-survey/benchmarks.ts

import { BrakeProblem } from "../periodic-newton/general.ts";
import { collinearOrbits, majorReturns } from "./collinear.ts";
import { splitTraces } from "./stability.ts";

/** Every collinear brake orbit of the masses [m1, m2, m3], with its period and split traces, shortest period first. */
export function orbitsWithStability(masses: number[]) {
  const p = new BrakeProblem(masses), { roots } = collinearOrbits(masses), out = [];
  const seen: number[] = [];
  for (const r of roots) {
    if (seen.some((s) => Math.abs(s - r.x) < 1e-7)) continue;
    const b = majorReturns(p, r.x, 0, 1).points[0]![0];
    seen.push(r.x, b);
    const period = Math.abs(b - r.x) < 1e-7 ? r.halfPeriod : 2 * r.halfPeriod;
    out.push({ a: r.x, b, period, ...splitTraces(p, r.x, period) });
  }
  return out.sort((u, v) => u.period - v.period);
}

if (import.meta.main) {
  const CASES: { hm: number[]; says: string }[] = [
    { hm: [1, 1, 1], says: "along: stable, near the 1:2 edge (HM §V)" },
    { hm: [0.9, 1, 1.1], says: "along: UNSTABLE (HM Fig. 5)" },
    { hm: [0.6, 1.8, 0.6], says: "along: near a 1:3 resonance (HM Fig. 9)" },
    { hm: [0.84, 0.2, 1.96], says: "along: stable, 9-island chain nearby (HM Fig. 10b)" },
    { hm: [0.2, 1.4, 1.4], says: "along: just inside the unstable region (HM §VII, (Ia, Ib) = (20, 60))" },
    { hm: [3, 2, 4], says: "our 3:4:2 (C = 2 in the middle): P stable both ways" },
  ];
  for (const c of CASES) {
    const masses = [c.hm[0]!, c.hm[2]!, c.hm[1]!], t0 = Date.now(), list = orbitsWithStability(masses);
    console.log(`HM (m1, m0, m2) = (${c.hm.join(", ")}): ${c.says}   [${list.length} orbits, ${Date.now() - t0} ms]`);
    for (const o of list.slice(0, 3))
      console.log(`   a ${o.a.toFixed(8).padStart(11)}  b ${o.b.toFixed(8).padStart(11)}  period ${o.period.toFixed(6)}  T_along ${o.along.toFixed(5).padStart(10)}  T_off ${o.off.toFixed(5).padStart(10)}  closure ${o.closure.toExponential(0)}`);
  }
}
