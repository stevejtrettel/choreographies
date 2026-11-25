// Picture of the shotgun's orbits: both rest points of each orbit (start and other end, mirrored to
// y ≥ 0), colored by k, over the decay map's survivors (light gray).
//   node slop/prototypes/periodic-newton/plot-orbits.ts island|domain
// Writes output/periodic-newton/orbits-<which>.png.

import { readFileSync, writeFileSync } from "node:fs";
import { encodePng } from "../../png.ts";

const which = process.argv[2] ?? "island";
const run = JSON.parse(readFileSync(`output/periodic-newton/shotgun-${which}.json`, "utf8"));
const map = JSON.parse(readFileSync(which === "island" ? "data/decay/island-342.json" : "data/decay/triangle-342.json", "utf8"));
const panel = which === "island" ? map.panels[0] : map.panels.find((p: { masses: number[] }) => p.masses.join() === "3,4,2");

// Window (x0, y0, x1, y1) and pixels.
const [X0, Y0, X1, Y1] = which === "island" ? [0.02, 0, 0.14, 0.05] : [-0.05, 0, 0.55, 0.9];
const W = 1200, Hpx = Math.round((W * (Y1 - Y0)) / (X1 - X0));
const rgb = new Uint8Array(W * Hpx * 3).fill(255);
const px = (x: number, y: number) => [Math.round(((x - X0) / (X1 - X0)) * W), Math.round(((Y1 - y) / (Y1 - Y0)) * Hpx)];
const put = (i: number, j: number, c: number[]) => { if (i >= 0 && i < W && j >= 0 && j < Hpx) rgb.set(c, (j * W + i) * 3); };

// Survivors as light gray cells.
panel.codes.forEach((c: number, n: number) => {
  if (c !== 3) return;
  const x = map.x0 + (n % map.cols) * map.spacing, y = map.y0 + Math.floor(n / map.cols) * map.spacing;
  const [a, b] = px(x - map.spacing / 2, y + map.spacing / 2), [e, f] = px(x + map.spacing / 2, y - map.spacing / 2);
  for (let i = a; i < e; i++) for (let j = b; j < f; j++) put(i, j, [225, 225, 225]);
});

// k colors (cycled).
const K = [[0, 0, 0], [230, 159, 0], [86, 180, 233], [0, 158, 115], [213, 94, 0], [0, 114, 178], [204, 121, 167], [120, 60, 160], [160, 120, 0], [0, 90, 60], [200, 0, 60], [90, 90, 90]];
for (const o of run.orbits as { k: number; a: number[]; b: number[] }[]) {
  for (const p of [o.a, o.b]) {
    const [i, j] = px(p[0]!, Math.abs(p[1]!));
    for (let di = -3; di <= 3; di++) for (let dj = -3; dj <= 3; dj++) if (di * di + dj * dj <= 9) put(i + di, j + dj, K[(o.k - 1) % K.length]!);
  }
}
const file = `output/periodic-newton/orbits-${which}.png`;
writeFileSync(file, encodePng(W, Hpx, rgb));
console.log(file, W, Hpx);
