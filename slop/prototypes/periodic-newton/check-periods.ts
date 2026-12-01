// How well does integrating a Newton start reproduce the periodic orbit? For each island orbit of a
// run: integrate the start through m full periods (2k·m returns) and measure how far the 2k·m-th
// return is from the start at rest: |(x′ − x, y′ − y, ẋ′, ẏ′)|.
//   node slop/prototypes/periodic-newton/check-periods.ts window-K22 [--outside] [--M=6]
// --outside: the orbits outside the island instead.

import { sectionRun } from "../../../src/sections/brake-342.ts";
import { allOrbits } from "./island.ts";

const flags = process.argv.slice(2).filter((a) => a.startsWith("--")), runs = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const outside = flags.includes("--outside"), M = Number(flags.find((f) => f.startsWith("--M="))?.slice(4) ?? 6);
console.log(` k  start                     half period   error after 1 … ${M} periods`);
for (const o of allOrbits(runs).filter((q) => q.island !== outside)) {
  let run;
  try { run = sectionRun(o.a[0], o.a[1], 2 * o.k * M, { tol: 1e-13 }); }
  catch (err) { console.log(`${String(o.k).padStart(2)}  (${o.a[0].toFixed(6)}, ${o.a[1].toFixed(6)})  failed: ${(err as Error).message}`); continue; }
  const [x, y] = o.a;
  const errs = Array.from({ length: M }, (_, m) => {
    const p = run.points[2 * o.k * (m + 1)];
    return p ? Math.hypot(p[0] - x, p[1] - y, p[2], p[3]).toExponential(0).padStart(6) : "  —   ";
  });
  console.log(`${String(o.k).padStart(2)}  (${x.toFixed(6)}, ${y.toFixed(6)})  ${o.halfPeriod.toFixed(4).padStart(9)}   ${errs.join(" ")}`);
}
