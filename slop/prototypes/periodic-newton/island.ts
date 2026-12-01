// "In the island": a rest point (x, ±y) within 2 cells of a survivor of data/decay/island-342.json.
// Shared by island-orbits.ts and animate-island.ts.

import { readFileSync } from "node:fs";

export type Pt = [number, number];
export type Orbit = { k: number; a: Pt; b: Pt; halfPeriod: number; hits: number };

export const map = JSON.parse(readFileSync("data/decay/island-342.json", "utf8"));
const codes: number[] = map.panels[0].codes;
const survivor = (c: number, r: number) => c >= 0 && c < map.cols && r >= 0 && r < map.rows && codes[r * map.cols + c] === 3;

/** Distance in cells (max norm) from (x, |y|) to the nearest survivor, up to 5. */
export function cellsToIsland([x, y]: Pt): number {
  const c = Math.round((x - map.x0) / map.spacing), r = Math.round((Math.abs(y) - map.y0) / map.spacing);
  let best = 99;
  for (let i = -5; i <= 5; i++) for (let j = -5; j <= 5; j++) if (survivor(c + i, r + j)) best = Math.min(best, Math.max(Math.abs(i), Math.abs(j)));
  return best;
}

/** Both rest points within 2 cells of the island. */
export const inIsland = (o: { a: Pt; b: Pt }) => cellsToIsland(o.a) <= 2 && cellsToIsland(o.b) <= 2;

const near = (p: Pt, q: Pt) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 1e-7;
const mirror = (p: Pt): Pt => [p[0], -p[1]];
/** The same orbit: same k, {start, other end} equal up to order and the mirror y → −y. */
export const sameOrbit = (o: Orbit, q: Orbit) => o.k === q.k &&
  [[q.a, q.b], [q.b, q.a], [mirror(q.a), mirror(q.b)], [mirror(q.b), mirror(q.a)]].some(([p, r]) => near(o.a, p!) && near(o.b, r!));

/** Every orbit of several shotgun runs, merged; `found` = hits per run, `island` = both rest points in the island. */
export function allOrbits(runs: string[]) {
  const merged: (Orbit & { found: Record<string, number>; island: boolean })[] = [];
  for (const run of runs) {
    const { orbits } = JSON.parse(readFileSync(`output/periodic-newton/shotgun-${run}.json`, "utf8")) as { orbits: Orbit[] };
    for (const o of orbits) {
      const m = runs.length > 1 ? merged.find((q) => sameOrbit(q, o)) : undefined;
      if (m) m.found[run] = o.hits;
      else merged.push({ ...o, found: { [run]: o.hits }, island: inIsland(o) });
    }
  }
  return merged.sort((p, q) => p.k - q.k || p.a[0] - q.a[0]);
}

/** The island orbits of several shotgun runs, merged; `found` = hits per run. */
export const islandOrbits = (runs: string[]) => allOrbits(runs).filter((o) => o.island);

/** The nudge test's late growth per period (perturb.ts, NOTES §15): over the last 3 periods whose
 *  separation is still below 1e-4 (fewer if fewer); Infinity if past 1e-4 within the first period. */
export function lateGrowth(seps: (number | null)[], small = 1e-4): number {
  let last = -1;
  for (let m = 0; m < seps.length && seps[m] != null && Number.isFinite(seps[m]!) && seps[m]! < small; m++) last = m;
  return last >= 3 ? (seps[last]! / seps[last - 3]!) ** (1 / 3) : last >= 1 ? seps[last]! / seps[last - 1]! : Infinity;
}
