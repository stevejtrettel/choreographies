// Check: G ≈ 0 at Hristov's orbits at half their period, and not at nearby times.
//   node slop/prototypes/periodic-newton/check-g.ts

import { readFileSync } from "node:fs";
import { G } from "./g.ts";

const ivan = JSON.parse(readFileSync(new URL("../floquet/ivan-342.json", import.meta.url), "utf8"));
const norm = (g: number[]) => Math.max(...g.map(Math.abs));

for (const o of ivan.orbits) {
  const x = Number(o.x), y = Number(o.y), t = Number(o.periodCrossingTimes) / 2;
  console.log(`${o.name}: (x, y) = (${x}, ${y}), t = ${t}`);
  for (const dt of [0, 1e-6, 1e-3, 0.1]) {
    const g = G(x, y, t + dt);
    console.log(`  t + ${dt.toExponential(0).padEnd(6)} |G| = ${norm(g).toExponential(2)}   G = ${g.map((v) => v.toExponential(2)).join(", ")}`);
  }
}
