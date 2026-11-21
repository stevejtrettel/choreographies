// Correctness checks for the escape maps (docs/plans/escape-maps.md §6).
//   node --experimental-strip-types slop/escape-checks.ts
// 1. Equal masses: the mirror (s1, s2, s3) → (s1, −s2, s3) swaps bodies 1 and 2;
//    the 120° rotation about the Lagrange point permutes the bodies cyclically.
//    Every start trusted at both ends must agree up to that relabelling.
// 2. The Pythagorean problem (masses 3, 4, 5): stage 1 record written to
//    output/escape-pythag/ for the double-double stage, which should find that
//    mass 3 (body 1 here) escapes.
import { mkdirSync, writeFileSync } from "node:fs";
import { ThreeBodyShape } from "../src/coords/shape.ts";
import { brakeState } from "../src/ics/brake.ts";
import { NBodySystem } from "../src/model/nbody.ts";
import { classifyShape, normalized } from "./escape-sphere.ts";

let seed = 7;
const rand = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const results: Record<string, { both: number; agree: number; perm?: string }> = {};
const rot = (s: number[], a: number) => [Math.cos(a) * s[0]! - Math.sin(a) * s[1]!, Math.sin(a) * s[0]! + Math.cos(a) * s[1]!, s[2]!];
const transforms: [string, (s: number[]) => number[]][] = [["mirror", (s) => [s[0]!, -s[1]!, s[2]!]], ["rotate +120°", (s) => rot(s, (2 * Math.PI) / 3)]];
const t0 = performance.now();
for (const [name, T] of process.argv.includes("--pythag-only") ? [] : transforms) {
  const pairs: [number, number][] = [];
  for (let n = 0; n < 150; n++) {
    let s: number[];
    do { s = [2 * rand() - 1, 2 * rand() - 1, rand()]; } while (Math.hypot(...s) > 1 || Math.hypot(...s) < 0.2 || s[2]! < 0.05);
    const L = Math.hypot(...s); s = s.map((c) => c / L);
    const a = classifyShape([1, 1, 1], s, n, 0).code, b = classifyShape([1, 1, 1], T(s), n, 1).code;
    if (a < 3 && b < 3) pairs.push([a, b]);
  }
  // Which permutation maps a's body to b's? Count the best one.
  const perms = [[0, 1, 2], [1, 0, 2], [0, 2, 1], [2, 1, 0], [1, 2, 0], [2, 0, 1]];
  let best = { perm: "", agree: -1 };
  for (const p of perms) { const agree = pairs.filter(([a, b]) => p[a] === b).length; if (agree > best.agree) best = { perm: p.map((k) => k + 1).join(""), agree }; }
  results[name] = { both: pairs.length, agree: best.agree, perm: best.perm };
}
console.log(`symmetry (equal masses, ${((performance.now() - t0) / 1000).toFixed(0)} s):`);
for (const [k, v] of Object.entries(results)) console.log(`  ${k}: ${v.agree}/${v.both} trusted pairs agree under body map 123 → ${v.perm}`);

// Pythagorean problem: masses 3, 4, 5 at (1, 3), (−2, −1), (1, −1), at rest.
const ratios = [3, 4, 5], shape = new ThreeBodyShape(normalized(ratios));
const s = [0, 0, 0]; shape.shape(Float64Array.of(1, 3, -2, -1, 1, -1), s);
if (s[2]! < 0) s[2] = -s[2]!; // the mirror image has the same escaping body
const rec = classifyShape(ratios, s, 0, 0);
console.log(`Pythagorean: shape (${s.map((c) => c.toFixed(4)).join(", ")}); double: code ${rec.code} (0 = mass 3 escapes), bodyP ${rec.bodyP}, t ${rec.t}, rmin ${rec.rmin}, tDiv ${rec.tDiv}`);
const dir = new URL("../output/escape-pythag/3-4-5/stage1/", import.meta.url);
mkdirSync(dir, { recursive: true });
// Its initial state, exactly as stage 1 builds it, so the double-double stage reruns it.
const system = new NBodySystem({ masses: normalized(ratios) }), y0 = new Float64Array(12);
brakeState(system, shape, s, -1, y0); system.toCenterOfMassFrame(y0, y0);
writeFileSync(new URL("N1.jsonl", dir), JSON.stringify({ ...rec, y0: Array.from(y0) }) + "\n");
writeFileSync(new URL("../output/escape-pythag/stage1.log", import.meta.url), "done: 1 start\n");
