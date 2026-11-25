// Animation of Newton over the island: for one k at a time, every guess (both island runs) moves
// along its saved Newton path. Colored by where it ends: one color per island orbit (§11), gray
// for an orbit outside the island, red fading out for a guess that failed. Rings mark the island
// orbits' rest points (both ends, mirrored to y ≥ 0). Survivors of the decay map in the background.
//   node slop/prototypes/periodic-newton/animate-island.ts
// Writes output/periodic-newton/island-paths.html (self-contained).

import { readFileSync, writeFileSync } from "node:fs";

type Pt = [number, number];
type Outcome = { x: number; y: number; k: number; status: string; path: [number, number, number][]; ox?: number; oy?: number };

// The 15 island orbits (§11), as their rest points: each orbit's start and other end, both signs of y.
const ORBITS: { k: number; a: Pt; b: Pt }[] = [
  { k: 1, a: [0.0770035629, 0], b: [0.0770035629, 0] },
  { k: 3, a: [0.065308, 0.017943], b: [0.065308, -0.017943] },
  { k: 5, a: [0.052935, 0], b: [0.094705, 0] },
  { k: 6, a: [0.071211, 0.023539], b: [0.071211, -0.023539] },
  { k: 6, a: [0.084957, 0.016668], b: [0.084957, -0.016668] },
  { k: 7, a: [0.077307, 0.014290], b: [0.077307, -0.014290] },
  { k: 7, a: [0.082486, 0.024364], b: [0.074346, -0.031919] },
  { k: 7, a: [0.084530, 0.033318], b: [0.084530, -0.033318] },
  { k: 7, a: [0.099515, 0], b: [0.099515, 0] },
  { k: 8, a: [0.085541, 0.002711], b: [0.066216, 0.010362] },
  { k: 11, a: [0.069454, 0.017493], b: [0.083227, 0.007980] },
  { k: 11, a: [0.085338, 0.005662], b: [0.064401, -0.009997] },
  { k: 11, a: [0.091129, 0.021019], b: [0.089223, 0.012640] },
  { k: 12, a: [0.048820, 0], b: [0.098656, 0] },
  { k: 12, a: [0.066802, 0.029409], b: [0.066802, -0.029409] },
];
/** Which island orbit a converged point is (any rest point, either sign of y), or −1. Six digits in the table, so 2e-6. */
const orbitOf = (x: number, y: number) =>
  ORBITS.findIndex((o) => [o.a, o.b].some((p) => Math.abs(p[0] - x) < 2e-6 && Math.abs(Math.abs(p[1]) - Math.abs(y)) < 2e-6));

const byK: Record<number, { paths: number[][]; dest: number[] }> = {};
for (const run of ["island", "island-fine"]) {
  const { outcomes } = JSON.parse(readFileSync(`output/periodic-newton/shotgun-${run}.json`, "utf8")) as { outcomes: Outcome[] };
  for (const o of outcomes) {
    const slot = (byK[o.k] ??= { paths: [], dest: [] });
    // Path as flat [x0, y0, x1, y1, …], 7 decimals; NaN landing points dropped.
    let path = o.path.filter((p) => Number.isFinite(p[0]) && Number.isFinite(p[1]));
    // A failed guess is shown only up to its smallest |H| (its last progress), then fades. Display
    // only: as a search rule this would also cut guesses that converge later (NOTES §12).
    if (o.status !== "converged" && path.length > 1) {
      let best = 0;
      path.forEach((p, i) => { if (Number.isFinite(p[2]) && p[2] < path[best]![2]) best = i; });
      path = path.slice(0, best + 1);
    }
    slot.paths.push(path.flatMap(([x, y]) => [+x.toFixed(7), +y.toFixed(7)]));
    // −2 failed, −1 converged to an orbit outside the island, else the island orbit's index.
    slot.dest.push(o.status === "converged" ? orbitOf(o.ox!, o.oy!) : -2);
  }
}

const map = JSON.parse(readFileSync("data/decay/island-342.json", "utf8"));
const survivors: number[] = [];
map.panels[0].codes.forEach((c: number, i: number) => { if (c === 3) survivors.push(+(map.x0 + (i % map.cols) * map.spacing).toFixed(4), +(map.y0 + Math.floor(i / map.cols) * map.spacing).toFixed(4)); });

const DATA = { orbits: ORBITS, survivors, spacing: map.spacing, byK };
const html = readFileSync(new URL("./island-paths.template.html", import.meta.url), "utf8").replace("/*DATA*/null", JSON.stringify(DATA));
writeFileSync("output/periodic-newton/island-paths.html", html);
const counts = Object.entries(byK).map(([k, v]) => `${k}: ${v.paths.length}`).join(", ");
console.log(`output/periodic-newton/island-paths.html, ${(html.length / 1e6).toFixed(1)} MB; guesses per k: ${counts}`);
