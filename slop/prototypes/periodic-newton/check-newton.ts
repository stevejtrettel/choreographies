// Check: Newton from starts moved off H1 (k = 7) and H2 (k = 8) by 1e-5 … 1e-3 comes back to them.
//   node slop/prototypes/periodic-newton/check-newton.ts

import { readFileSync } from "node:fs";
import { newton } from "./newton.ts";

const ivan = JSON.parse(readFileSync(new URL("../floquet/ivan-342.json", import.meta.url), "utf8"));
const K: Record<string, number> = { H1: 7, H2: 8 };

for (const o of ivan.orbits) {
  const x0 = Number(o.x), y0 = Number(o.y), k = K[o.name]!;
  for (const off of [1e-5, 1e-4, 1e-3]) {
    let r;
    try { r = newton(x0 + off, y0 - off, k); } catch (err) { console.log(`${o.name} off ${off}: ${(err as Error).message}`); continue; }
    const res = r.iterates.map((it) => it.residual.toExponential(0)).join(" → ");
    const dist = Math.hypot(r.x - x0, r.y - y0);
    console.log(`${o.name} off ${off.toExponential(0)}: ${r.converged ? "converged" : "NOT converged"}, distance to ${o.name} ${dist.toExponential(1)}   |H|: ${res}`);
  }
}
