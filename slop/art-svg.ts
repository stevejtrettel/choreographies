// The syzygy curves as a vector SVG (line art; the page is examples/syzygy-art/, the
// renderer viz/art-plane.ts, the plan docs/plans/syzygy-art.md).
//
//   node slop/art-svg.ts [--letters=10] [--view=x0,y0,x1,y1] [--width=2400] [--weight=1] [--light]
//
// Draws the curves with split letter ≤ letters (data/art/, from slop/art-curves.ts) in
// every copy of the triangle that meets the view, strokes weighted by split letter as on
// the page; white on black, or black on paper with --light. Curves under a quarter of a
// pixel are left out. Writes output/art/syzygy-curves-<letters>.svg.

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { COPIES, unfoldFreeFall } from "../src/ics/free-fall-symmetry.ts";

const opt = (k: string) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
const LETTERS = Number(opt("letters") ?? 10), W = Number(opt("width") ?? 2400), WEIGHT = Number(opt("weight") ?? 1);
const [x0, y0, x1, y1] = (opt("view") ?? "-1.8,-1.25,1.8,1.25").split(",").map(Number) as [number, number, number, number];
const light = process.argv.includes("--light");
const H = Math.round((W * (y1 - y0)) / (x1 - x0)), k = W / (x1 - x0);
// Strokes in units of a 1400-pixel-wide screen, as on the page, scaled to this width.
const width = (s: number) => Math.max(0.35, 2.6 * 0.8 ** (Math.max(1, s) - 1)) * WEIGHT * (W / 1400);

const data = new URL("../data/art/", import.meta.url);
const L = new Int32Array(readFileSync(new URL("lines.bin", data)).buffer.slice(0));
const P = new Float32Array(readFileSync(new URL("points.bin", data)).buffer.slice(0));
const n = L.length / 5;
const bySplit = new Map<number, string[]>();
const q: [number, number] = [0, 0], q2: [number, number] = [0, 0];
let drawn = 0;
for (let i = 0, o = 0; i < n; o += L[5 * i]!, i++) {
  const len = L[5 * i]!, s = L[5 * i + 1]!, kind = L[5 * i + 2]!;
  if (s > LETTERS || kind === 1) continue; // trust curves left out, as on the page by default
  // The curve's bounding circle, for culling.
  let bx0 = Infinity, by0 = Infinity, bx1 = -Infinity, by1 = -Infinity;
  for (let j = o; j < o + len; j++) { bx0 = Math.min(bx0, P[2 * j]!); bx1 = Math.max(bx1, P[2 * j]!); by0 = Math.min(by0, P[2 * j + 1]!); by1 = Math.max(by1, P[2 * j + 1]!); }
  const cx = (bx0 + bx1) / 2, cy = (by0 + by1) / 2, r = Math.hypot(bx1 - bx0, by1 - by0) / 2;
  for (const { perm, mirrored } of COPIES) {
    unfoldFreeFall(cx, cy, perm, mirrored, q);
    unfoldFreeFall(cx + r, cy, perm, mirrored, q2);
    const R = Math.hypot(q2[0] - q[0], q2[1] - q[1]) * k, X = (q[0] - x0) * k, Y = (y1 - q[1]) * k;
    if (R < 0.25 || X < -R || Y < -R || X > W + R || Y > H + R) continue;
    let d = "";
    for (let j = o; j < o + len; j++) {
      unfoldFreeFall(P[2 * j]!, P[2 * j + 1]!, perm, mirrored, q);
      d += `${j === o ? "M" : "L"}${((q[0] - x0) * k).toFixed(1)} ${((y1 - q[1]) * k).toFixed(1)}`;
    }
    let list = bySplit.get(s);
    if (!list) { list = []; bySplit.set(s, list); }
    list.push(d);
    drawn++;
  }
}
const ink = light ? "#151513" : "#f2f0ea", paper = light ? "#fbfaf6" : "#121211";
const groups = [...bySplit].sort((a, b) => b[0] - a[0]).map(([s, ds]) =>
  `<path d="${ds.join("")}" fill="none" stroke="${ink}" stroke-width="${width(s).toFixed(3)}" stroke-linecap="round" stroke-linejoin="round"/>`);
mkdirSync(new URL("../output/art/", import.meta.url), { recursive: true });
const file = new URL(`../output/art/syzygy-curves-${LETTERS}${light ? "-light" : ""}.svg`, import.meta.url);
writeFileSync(file, `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><rect width="${W}" height="${H}" fill="${paper}"/>${groups.join("")}</svg>`);
console.log(`${drawn} curves drawn; wrote ${file.pathname}`);
