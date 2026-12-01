// Animation of Newton over the island: for one k at a time, every guess of the given shotgun runs
// moves along its saved Newton path. Colored by where it ends: one color per island orbit, gray
// for an orbit outside the island, red fading out for a guess that failed. Rings mark the island
// orbits' rest points (both ends, mirrored to y ≥ 0). Survivors of the decay map in the background.
//   node slop/prototypes/periodic-newton/animate-island.ts [runs …]     default: island island-fine
// Writes output/periodic-newton/island-paths[-<runs>].html (self-contained) and the same data as
// .json, for the page with the live orbit (index.html: click a dot to integrate its orbit).

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { allOrbits, lateGrowth, map } from "./island.ts";

type Outcome = { x: number; y: number; k: number; status: string; path: [number, number, number][]; ox?: number; oy?: number };

const runs = process.argv.length > 2 ? process.argv.slice(2) : ["island", "island-fine"];
// Every orbit the runs found (full precision, for launching), marked in the island or not.
const ORBITS: { k: number; a: [number, number]; b: [number, number]; halfPeriod: number; island: boolean; late?: number; growth?: number }[] =
  allOrbits(runs).map(({ k, a, b, halfPeriod, island }) => ({ k, a, b, halfPeriod, island }));
// The nudge test's stability guess (perturb.ts, NOTES §15), where it has been run: late growth per
// period (≈ 1 stable-looking; null: past 1e-4 within a period or two) and the mean growth from ε.
for (const file of [`perturb-${runs.join("-")}.json`, `perturb-${runs.join("-")}-outside.json`]) {
  if (!existsSync(`output/periodic-newton/${file}`)) continue;
  const { rows } = JSON.parse(readFileSync(`output/periodic-newton/${file}`, "utf8")) as { rows: { k: number; x: number; y: number; growth: number | null; seps: (number | null)[] }[] };
  for (const r of rows) {
    const o = ORBITS.find((q) => q.k === r.k && q.a[0] === r.x && q.a[1] === r.y);
    if (o) { o.late = lateGrowth(r.seps); o.growth = r.growth ?? Infinity; }
  }
}
const byOrbitK: Record<number, number[]> = {};
ORBITS.forEach((o, i) => (byOrbitK[o.k] ??= []).push(i));
/** Which orbit a guess at k converged to (any rest point, either sign of y, k a multiple of its k), or −1 if none matches. */
function orbitOf(x: number, y: number, k: number): number {
  for (let j = 1; j <= k; j++) {
    if (k % j !== 0) continue;
    for (const i of byOrbitK[j] ?? []) {
      const o = ORBITS[i]!;
      if ([o.a, o.b].some((p) => Math.abs(p[0] - x) < 1e-6 && Math.abs(Math.abs(p[1]) - Math.abs(y)) < 1e-6)) return i;
    }
  }
  return -1;
}

const byK: Record<number, { paths: number[][]; dest: number[] }> = {};
let xMin = Infinity, xMax = -Infinity, yMax = 0;
for (const run of runs) {
  const { outcomes } = JSON.parse(readFileSync(`output/periodic-newton/shotgun-${run}.json`, "utf8")) as { outcomes: Outcome[] };
  for (const o of outcomes) {
    const slot = (byK[o.k] ??= { paths: [], dest: [] });
    xMin = Math.min(xMin, o.x); xMax = Math.max(xMax, o.x); yMax = Math.max(yMax, Math.abs(o.y));
    // Path as flat [x0, y0, x1, y1, …], 7 decimals; NaN landing points dropped.
    let path = o.path.filter((p) => Number.isFinite(p[0]) && Number.isFinite(p[1]));
    // A failed guess is shown only up to its smallest |H| (its last progress), then fades. Display
    // only: as a search rule this would also cut guesses that converge later (NOTES §12).
    if (o.status !== "converged" && path.length > 1) {
      let best = 0;
      path.forEach((p, i) => { if (Number.isFinite(p[2]) && p[2] < path[best]![2]) best = i; });
      path = path.slice(0, best + 1);
      // Stalled: from the first point it never again leaves by 5e-4 (a few pixels; it may still
      // crawl), it stays 2 more steps, then fades.
      const stall = path.findIndex((p, i) => path.slice(i + 1).every((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) < 5e-4));
      path = path.slice(0, Math.min(path.length, stall + 3));
    }
    slot.paths.push(path.flatMap(([x, y]) => [+x.toFixed(7), +y.toFixed(7)]));
    // −2 failed, −1 converged but matches no orbit, else the orbit's index.
    slot.dest.push(o.status === "converged" ? orbitOf(o.ox!, o.oy!, o.k) : -2);
  }
}

const survivors: number[] = [];
map.panels[0].codes.forEach((c: number, i: number) => { if (c === 3) survivors.push(+(map.x0 + (i % map.cols) * map.spacing).toFixed(4), +(map.y0 + Math.floor(i / map.cols) * map.spacing).toFixed(4)); });

// The view: the starts and the island orbits' rest points, plus 3 cells.
for (const o of ORBITS.filter((q) => q.island)) for (const [x, y] of [o.a, o.b]) { xMin = Math.min(xMin, x); xMax = Math.max(xMax, x); yMax = Math.max(yMax, Math.abs(y)); }
const pad = 3 * map.spacing;
const view = [xMin - pad, xMax + pad, -pad, yMax + pad].map((v) => +v.toFixed(4));
const DATA = { orbits: ORBITS, survivors, spacing: map.spacing, view, runs, byK };
const out = `output/periodic-newton/island-paths${runs.join() === "island,island-fine" ? "" : "-" + runs.join("-")}.html`;
const html = readFileSync(new URL("./island-paths.template.html", import.meta.url), "utf8").replace("/*DATA*/null", JSON.stringify(DATA));
writeFileSync(out, html);
writeFileSync(out.replace(/html$/, "json"), JSON.stringify(DATA));
const counts = Object.entries(byK).map(([k, v]) => `${k}: ${v.paths.length}`).join(", ");
const most = Math.max(...Object.keys(byK).map((k) => ORBITS.filter((o) => o.island && +k % o.k === 0).length));
const nudged = ORBITS.filter((o) => o.late !== undefined).length;
const unmatched = Object.values(byK).reduce((n, v) => n + v.dest.filter((d) => d === -1).length, 0);
console.log(`${out}, ${ORBITS.length} orbits, ${ORBITS.filter((o) => o.island).length} in the island (at most ${most} at one k), ${unmatched} converged guesses matched no orbit, ${nudged} with the nudge test, ${(html.length / 1e6).toFixed(1)} MB; guesses per k: ${counts}`);
