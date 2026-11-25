// Which step h for the nearby starts? ∂G/∂x and ∂G/∂y by [G(+h) − G(−h)] / 2h at Hristov's
// orbits, for h = 1e-2 … 1e-10. Look for the range of h where the columns agree. NOTES.md §2.
//   node slop/prototypes/periodic-newton/step-size.ts

import { readFileSync } from "node:fs";
import { G } from "./g.ts";

const ivan = JSON.parse(readFileSync(new URL("../floquet/ivan-342.json", import.meta.url), "utf8"));
const fmt = (c: number[]) => c.map((v) => v.toExponential(6).padStart(14)).join(" ");
const diff = (a: number[], b: number[]) => Math.max(...a.map((v, k) => Math.abs(v - b[k]!))) / Math.max(...b.map(Math.abs));

for (const o of ivan.orbits) {
  const x = Number(o.x), y = Number(o.y), t = Number(o.periodCrossingTimes) / 2;
  console.log(`${o.name}           ∂G/∂x                                       ∂G/∂y                                    change from previous h (x, y)`);
  let prev: [number[], number[]] | null = null;
  for (let e = 2; e <= 10; e++) {
    const h = 10 ** -e;
    const col = (dx: number, dy: number) => {
      const up = G(x + dx, y + dy, t), down = G(x - dx, y - dy, t);
      return up.map((v, k) => (v - down[k]!) / (2 * h));
    };
    const cx = col(h, 0), cy = col(0, h);
    const change = prev ? `${diff(cx, prev[0]).toExponential(1)}  ${diff(cy, prev[1]).toExponential(1)}` : "";
    console.log(`h = 1e-${String(e).padEnd(3)} ${fmt(cx)}   ${fmt(cy)}   ${change}`);
    prev = [cx, cy];
  }
}
