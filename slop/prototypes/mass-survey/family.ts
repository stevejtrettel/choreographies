// Follow one collinear brake orbit family over the mass triangle by continuation (P's by default:
// the 3:4:2 orbit at the base of the island, light body in the middle, at rest at x ≈ 0.077 and
// back at the same x after one half period). Masses m1 + m2 + m3 = 1 on a lattice of step h, C = m3
// the middle body, m1 ≤ m2 (the other half is the mirror image x → −x).
//
// From each solved triple, its unsolved lattice neighbours are solved by a secant on
// f(x) = ẋ′ at the first major return (collinear.ts), started at the neighbour's x (extrapolated
// from two solved neighbours in a line when there are), and accepted only if it converges near the
// prediction with a nearby half period: so the walk stays on one family and stops where the family
// folds or the step is too big. Then the exact split stability (stability.ts).
//
//   node slop/prototypes/mass-survey/family.ts [--h=0.005] [--start=3,4,2] [--x=0.07700356293284] [--b=<other rest point>] [--half=1.78] [--k=1] [--name=P]
// Writes output/mass-survey/family-<name>-h<h>.json: { h, start, results: [{ i, j, masses, x, halfPeriod, along, off, closure }] }
// with masses = (i h, 1 − (i + j) h, j h).

import { mkdirSync, writeFileSync } from "node:fs";
import { BrakeProblem } from "../periodic-newton/general.ts";
import { f, majorReturns } from "./collinear.ts";
import { splitTraces } from "./stability.ts";

const opt = (k: string, d: string) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const h = Number(opt("h", "0.005")), name = opt("name", "P");
const K = Number(opt("k", "1")); // the orbit is at rest again at the K-th major return
const start = opt("start", "3,4,2").split(",").map(Number), sum = start.reduce((a, b) => a + b, 0);
const x0 = Number(opt("x", "0.07700356293284"));
// The other rest point of the start orbit (the same as x for P's kind) and its half period.
const b0 = Number(opt("b", String(x0))), half0 = Number(opt("half", "1.78"));

type Row = { i: number; j: number; masses: number[]; x: number; b: number; halfPeriod: number; period: number; along: number; off: number; closure: number };
const key = (i: number, j: number) => `${i},${j}`;
const massesOf = (i: number, j: number) => [i * h, 1 - (i + j) * h, j * h].map((v) => +v.toFixed(9));
const inside = (i: number, j: number) => i >= 1 && j >= 1 && 1 - (i + j) * h >= i * h - 1e-12; // m1 ≥ h, m3 ≥ h, m1 ≤ m2

/** The family's orbit near the guess (rest at x ≈ guess, at rest again at b ≈ bGuess after one half
 *  period ≈ halfGuess): secant on f, checks; null if it fails. Period: the half period if b = x
 *  (P's kind), else twice it. */
function solve(masses: number[], guess: number, halfGuess: number, bGuess: number): Omit<Row, "i" | "j" | "masses"> | null {
  const p = new BrakeProblem(masses);
  let a = guess, b = guess + 1e-4, fa = f(p, a, K), fb = f(p, b, K);
  for (let k = 0; k < 40 && Number.isFinite(fa) && Number.isFinite(fb); k++) {
    if (Math.abs(fb) < 1e-12) break;
    const c = b - (fb * (b - a)) / (fb - fa);
    if (!Number.isFinite(c) || Math.abs(c - guess) > 0.03) return null;
    a = b; fa = fb; b = c; fb = f(p, c, K);
  }
  if (!(Math.abs(fb) < 1e-10)) return null;
  let r;
  try { r = majorReturns(p, b, 0, K); } catch { return null; }
  const half = r.times[K - 1]!, back = r.points[K - 1]![0];
  if (Math.abs(back - bGuess) > 0.03 || Math.abs(half - halfGuess) > 0.15) return null;
  const period = Math.abs(back - b) < 1e-6 ? half : 2 * half;
  let s = { along: NaN, off: NaN, closure: NaN };
  try { s = splitTraces(p, b, period); } catch { /* NaN */ }
  return { x: b, b: back, halfPeriod: half, period, along: s.along, off: s.off, closure: s.closure };
}

// The start: the lattice point nearest the start masses, reached from the exact start masses in a few
// small steps (so the first guess is good).
const ms = start.map((m) => m / sum), i0 = Math.round(ms[0]! / h), j0 = Math.round(ms[2]! / h);
let guess = x0, halfGuess = half0, bGuess = b0;
for (let s = 1; s <= 4; s++) {
  const t = s / 4, m = [ms[0]! + t * (i0 * h - ms[0]!), 0, ms[2]! + t * (j0 * h - ms[2]!)];
  m[1] = 1 - m[0]! - m[2]!;
  const r = solve(m, guess, halfGuess, bGuess);
  if (!r) throw new Error(`lost the start orbit on the way to the lattice at step ${s}`);
  guess = r.x; halfGuess = r.halfPeriod; bGuess = r.b;
}
const done = new Map<string, Row>(), failed = new Set<string>();
const first = solve(massesOf(i0, j0), guess, halfGuess, bGuess)!;
done.set(key(i0, j0), { i: i0, j: j0, masses: massesOf(i0, j0), ...first });

const NB = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, -1], [-1, 1]] as const;
const queue: [number, number][] = [[i0, j0]];
const t0 = Date.now();
while (queue.length) {
  const [i, j] = queue.shift()!, here = done.get(key(i, j))!;
  for (const [di, dj] of NB) {
    const ni = i + di, nj = j + dj, k = key(ni, nj);
    if (!inside(ni, nj) || done.has(k) || failed.has(k)) continue;
    // Predictor: extrapolate along the step if the point behind is solved too.
    const back = done.get(key(i - di, j - dj));
    const g = back ? 2 * here.x - back.x : here.x, hg = back ? 2 * here.halfPeriod - back.halfPeriod : here.halfPeriod;
    const bg = back ? 2 * here.b - back.b : here.b;
    const r = solve(massesOf(ni, nj), g, hg, bg) ?? (back ? solve(massesOf(ni, nj), here.x, here.halfPeriod, here.b) : null);
    if (!r) { failed.add(k); continue; }
    done.set(k, { i: ni, j: nj, masses: massesOf(ni, nj), ...r });
    queue.push([ni, nj]);
    if (done.size % 500 === 0) console.log(`${done.size} solved, ${failed.size} failed, ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  }
}
const rows = [...done.values()], st = (t: number) => Math.abs(t) < 2;
console.log(`${name}, h = ${h}: ${rows.length} solved, ${failed.size} lattice points where the family was lost, ${((Date.now() - t0) / 1000).toFixed(0)} s`);
console.log(`  stable along ${rows.filter((r) => st(r.along)).length}, off ${rows.filter((r) => st(r.off)).length}, both ${rows.filter((r) => st(r.along) && st(r.off)).length}`);
mkdirSync("output/mass-survey", { recursive: true });
const file = `output/mass-survey/family-${name}-h${h}.json`;
writeFileSync(file, JSON.stringify({ h, start, x0, results: rows, lost: [...failed] }));
console.log(`wrote ${file}`);
