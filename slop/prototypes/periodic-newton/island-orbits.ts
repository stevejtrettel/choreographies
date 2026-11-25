// The orbits in the island, merged over shotgun runs. "In the island": both rest points (start and
// other end, mirrored to y ≥ 0) within 2 cells of a survivor of data/decay/island-342.json.
//   node slop/prototypes/periodic-newton/island-orbits.ts island island-fine
// Prints the merged list and which runs found each orbit (with hits).

import { readFileSync } from "node:fs";

type Pt = [number, number];
type Orbit = { k: number; a: Pt; b: Pt; halfPeriod: number; hits: number };

const map = JSON.parse(readFileSync("data/decay/island-342.json", "utf8"));
const codes: number[] = map.panels[0].codes;
const survivor = (c: number, r: number) => c >= 0 && c < map.cols && r >= 0 && r < map.rows && codes[r * map.cols + c] === 3;
/** Distance in cells (max norm) from (x, |y|) to the nearest survivor, up to 5. */
function cellsToIsland([x, y]: Pt): number {
  const c = Math.round((x - map.x0) / map.spacing), r = Math.round((Math.abs(y) - map.y0) / map.spacing);
  let best = 99;
  for (let i = -5; i <= 5; i++) for (let j = -5; j <= 5; j++) if (survivor(c + i, r + j)) best = Math.min(best, Math.max(Math.abs(i), Math.abs(j)));
  return best;
}

const near = (p: Pt, q: Pt) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 1e-7;
const mirror = (p: Pt): Pt => [p[0], -p[1]];
const same = (o: Orbit, q: Orbit) => o.k === q.k &&
  [[q.a, q.b], [q.b, q.a], [mirror(q.a), mirror(q.b)], [mirror(q.b), mirror(q.a)]].some(([p, r]) => near(o.a, p!) && near(o.b, r!));

const runs = process.argv.slice(2);
const merged: (Orbit & { found: Record<string, number> })[] = [];
for (const run of runs) {
  const { orbits } = JSON.parse(readFileSync(`output/periodic-newton/shotgun-${run}.json`, "utf8")) as { orbits: Orbit[] };
  for (const o of orbits) {
    if (cellsToIsland(o.a) > 2 || cellsToIsland(o.b) > 2) continue;
    const m = merged.find((q) => same(q, o));
    if (m) m.found[run] = o.hits;
    else merged.push({ ...o, found: { [run]: o.hits } });
  }
}
merged.sort((p, q) => p.k - q.k || p.a[0] - q.a[0]);

const P = 1.7789447675; // P's half period
const f = (p: Pt) => `(${p[0].toFixed(6)}, ${p[1].toFixed(6).padStart(9)})`;
console.log(`${merged.length} orbits in the island`);
console.log(` k  start                    other end                half period ÷ P   ${runs.map((r) => r.padStart(12)).join("")}`);
for (const o of merged)
  console.log(`${String(o.k).padStart(2)}  ${f(o.a)}  ${f(o.b)}  ${o.halfPeriod.toFixed(6)}  ${(o.halfPeriod / P).toFixed(4)}  ${runs.map((r) => String(o.found[r] ?? "—").padStart(12)).join("")}`);
