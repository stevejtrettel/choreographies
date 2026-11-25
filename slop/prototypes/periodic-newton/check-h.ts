// Check: H_k ≈ 0 at H1 (k = 7) and H2 (k = 8), and not at the neighboring k. Also prints the
// other end (x′, y′): H1 should rest at its mirror image (x, −y), H2 at (0.0662, 0.0104).
//   node slop/prototypes/periodic-newton/check-h.ts

import { readFileSync } from "node:fs";
import { kthReturn } from "./h.ts";

const ivan = JSON.parse(readFileSync(new URL("../floquet/ivan-342.json", import.meta.url), "utf8"));
const K: Record<string, number> = { H1: 7, H2: 8 };
const e = (v: number) => v.toExponential(2).padStart(10);

for (const o of ivan.orbits) {
  const x = Number(o.x), y = Number(o.y), k0 = K[o.name]!;
  console.log(`${o.name}: (x, y) = (${x.toFixed(10)}, ${y.toFixed(10)})`);
  for (const k of [k0 - 1, k0, k0 + 1]) {
    const [xp, yp, dx, dy] = kthReturn(x, y, k);
    console.log(`  k = ${String(k).padEnd(3)} H = (${e(dx)}, ${e(dy)})   other end (x′, y′) = (${xp.toFixed(10)}, ${yp.toFixed(10)})`);
  }
}
