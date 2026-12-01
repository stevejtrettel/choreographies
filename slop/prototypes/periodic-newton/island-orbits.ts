// The orbits in the island, merged over shotgun runs. "In the island": both rest points (start and
// other end, mirrored to y ≥ 0) within 2 cells of a survivor of data/decay/island-342.json.
//   node slop/prototypes/periodic-newton/island-orbits.ts island island-fine
// Prints the merged list and which runs found each orbit (with hits).

import { islandOrbits, type Pt } from "./island.ts";

const runs = process.argv.slice(2);
const merged = islandOrbits(runs);

const P = 1.7789447675; // P's half period
const f = (p: Pt) => `(${p[0].toFixed(6)}, ${p[1].toFixed(6).padStart(9)})`;
console.log(`${merged.length} orbits in the island`);
console.log(` k  start                    other end                half period ÷ P   ${runs.map((r) => r.padStart(12)).join("")}`);
for (const o of merged)
  console.log(`${String(o.k).padStart(2)}  ${f(o.a)}  ${f(o.b)}  ${o.halfPeriod.toFixed(6)}  ${(o.halfPeriod / P).toFixed(4)}  ${runs.map((r) => String(o.found[r] ?? "—").padStart(12)).join("")}`);
