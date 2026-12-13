// Collinear brake orbits by bounce sequence (NOTES.md §16). A (m1) at (−½, 0), B (m2) at (½, 0),
// C (m3) at rest at (x, 0) between them. Each start is integrated ONCE, until the middle body has
// bounced N + 1 times. The run is written down as
//   - its word: the bounces in order, a = C off A, b = C off B;
//   - every maximum of I ("M"), with the number of bounces before it (its gap), its time, and there
//     f = ẋ′ (the rate of the shape) and x′ (the shape).
// The start is at rest again at an M exactly when f = 0 there. Unlike collinear.ts, no maxima are
// counted and none are thrown away: f "at the same M" of two neighbouring starts means the M in the
// same gap of the same word (if the two have different numbers of maxima in that gap, the ones
// nearest in time). A rest is always a clean maximum of I (Ï = −2U < 0 there), so the M of a rest
// is present on both sides of its zero.
//
// The search, for one mass triple (search()):
//  1. n + 1 starts evenly spaced in x on (−½ + edge, ½ − edge).
//  2. Wherever two neighbours' strings of bounces and maxima differ (a different bounce, or a maximum
//     of I that one has and the other does not), a start is put halfway between them, again and
//     again until the gap is below `floor` (or the cap on the number of runs is reached; reported).
//     Measured at 3:4:2, N = 12: with this rule the same 197 orbits come out for n = 250 … 4000;
//     refining only where the bounces differ needed n = 32000 to find 196 of them.
//  3. Between neighbours, for every M in a gap of the part of the words they share: a sign change of
//     f is refined (Illinois), the word up to that gap being required to stay the same. |f| < 1e-9:
//     a zero. If the bracket closes to rounding with the sign change still there, the zero is kept
//     and marked "unresolved": f changes too fast in x for ordinary precision to bring it to 1e-9.
//  4. A zero whose own run is already at rest at an earlier M is the same start resting again: dropped.
//  5. Each zero's orbit has another rest point b = x′ there. Its zero is the one nearest b whose word
//     is this one's reversed. If there is none the scan missed it: it is solved for from b and
//     counted as "repaired"; if that fails, "unpaired".
// Length of an orbit = the number of bounces between its two rests. Its name = those bounces.
//
// What is found: every orbit of at most N bounces whose start lies in a stretch of starts with the
// same word that is wider than about `floor` (and has a sign change of f at the scan's resolution).
//
// Detecting a bounce: in the Levi-Civita chart of a pair the coordinate z (q = z²) passes through 0
// at a collision, so z at the end of a step points opposite to z at its start. The time is found
// on the step's dense output. (On the line the pair is always in its chart at a collision.)
//
//   node slop/prototypes/mass-survey/bounce.ts --masses=3,4,2 [--N=12] [--n=1000] [--floor=1e-6] [--list]
//   node slop/prototypes/mass-survey/bounce.ts --masses=3,4,2 --compare=500,1000,2000   the same search at several n

import { EventLocator, freeFallStart, RegularizedStepper } from "../../../src/index.ts";
import { shape } from "../../../src/sections/brake-342.ts";
import { BrakeProblem } from "../periodic-newton/general.ts";
import { flow } from "./stability.ts";

export type Run = {
  x: number;
  word: string; //          the bounces: a, b (c = A off B cannot happen on the line)
  sig: string; //           the bounces and the maxima of I (M) in time order
  gap: Int32Array; //       per M: bounces before it
  f: Float64Array; //       per M: ẋ′
  xr: Float64Array; //      per M: x′
  t: Float64Array; //       per M: time
  end: "bounces" | "time" | "escape" | "integrator";
};

const LETTER = ["", "c", "a", "b"]; // by i + j of the pair: 0–1, 0–2, 1–2

/** One start, integrated until N + 1 bounces. */
export function run(p: BrakeProblem, x: number, N: number, tol = 1e-13): Run {
  const sys = p.system, m = sys.masses;
  const st = new RegularizedStepper(sys, { rtol: tol, atol: tol });
  // The inner Levi-Civita stepper is private in RegularizedStepper; read here, never written.
  const inner = st as unknown as { next: { stepper: { y: Float64Array; t: number; tPrev: number; interpolate(s: number, out: Float64Array): void }; pair: { pair: readonly [number, number] } | null } };
  const Idot = (_: number, s: Float64Array) => { let d = 0; for (let i = 0; i < 3; i++) d += m[i]! * (s[2 * i]! * s[6 + 2 * i]! + s[2 * i + 1]! * s[6 + 2 * i + 1]!); return 2 * d; };
  const Iddot = (_: number, s: Float64Array) => 4 * sys.kineticEnergy(s.subarray(6)) - 2 * sys.forceFunction(s.subarray(0, 6));
  const events = new EventLocator({ g: Idot, slope: Iddot }, 12);
  const y0 = freeFallStart(sys, x, 0, p.energy).y0, size0 = Math.abs(y0[2]! - y0[0]!);
  st.reset(0, y0);
  events.begin(0, st.y);
  let word = "", sig = "", end: Run["end"] = "bounces";
  const gap: number[] = [], f: number[] = [], xr: number[] = [], t: number[] = [], w = new Float64Array(9);
  const tMax = 10 + 2 * N;
  while (word.length <= N) {
    if (st.t >= tMax) { end = "time"; break; }
    const leg = inner.next, z0x = leg.stepper.y[0]!, z0y = leg.stepper.y[1]!;
    if (st.step() !== "ok") { end = "integrator"; break; }
    const q = st.y;
    if (Math.max(Math.abs(q[2]! - q[0]!), Math.abs(q[4]! - q[0]!), Math.abs(q[4]! - q[2]!)) > 20 * size0) { end = "escape"; break; }
    let tBounce = Infinity, letter = "";
    if (leg.pair !== null) {
      const y1 = leg.stepper.y;
      if (z0x * y1[0]! + z0y * y1[1]! < 0) {
        // z · z(start) goes from > 0 to < 0 once in this step: bisect for the s where it is 0.
        let lo = leg.stepper.tPrev, hi = leg.stepper.t;
        for (let it = 0; it < 60 && hi - lo > 1e-15 * Math.max(1, Math.abs(hi)); it++) { const mid = (lo + hi) / 2; leg.stepper.interpolate(mid, w); if (z0x * w[0]! + z0y * w[1]! > 0) lo = mid; else hi = mid; }
        leg.stepper.interpolate((lo + hi) / 2, w);
        tBounce = w[8]!; letter = LETTER[leg.pair.pair[0] + leg.pair.pair[1]]!;
      }
    }
    let before = "", after = "";
    for (const c of events.scan(st)) if (c.direction === -1) {
      const late = c.t > tBounce, g = word.length + (late ? 1 : 0);
      if (g > N) continue;
      const s = shape(c.y);
      gap.push(g); f.push(s[2]); xr.push(s[0]); t.push(c.t);
      if (late) after += "M"; else before += "M";
    }
    word += letter; sig += before + letter + after;
  }
  return { x, word, sig, gap: Int32Array.from(gap), f: Float64Array.from(f), xr: Float64Array.from(xr), t: Float64Array.from(t), end };
}

/** How many letters two words share at the start, and whether they then differ (within both). */
function common(a: string, b: string): { len: number; differ: boolean } {
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i++) if (a.charCodeAt(i) !== b.charCodeAt(i)) return { len: i, differ: true };
  return { len: n, differ: false };
}
const reversed = (s: string) => s.split("").reverse().join("");

export type Zero = { x: number; gap: number; f: number; half: number; b: number; word: string; unresolved: boolean; repaired: boolean };
export type Orbit = { a: number; b: number; word: string; bounces: number; half: number; period: number; unresolved: boolean; repaired: boolean; along: number; off: number; closure: number };
export type Found = { masses: number[]; N: number; n: number; floor: number; runs: number; capped: boolean; boundaries: number; lost: number; zeros: number; unresolved: number; repaired: number; unpaired: number; orbits: Orbit[]; seconds: { scan: number; refine: number; zeros: number; stability: number } };

/** Every collinear brake orbit of the masses with at most N bounces between its rests (see the top). */
export function search(masses: number[], { N = 12, n = 1000, edge = 0.005, floor = 1e-6, cap = 200000, stability = true } = {}): Found {
  const p = new BrakeProblem(masses), T0 = Date.now();
  let count = 0;
  const go = (x: number, bounces = N) => { count++; return run(p, x, bounces); };
  // 1. the even scan
  let runs = Array.from({ length: n + 1 }, (_, i) => go(-0.5 + edge + ((1 - 2 * edge) * i) / n));
  const T1 = Date.now();
  // 2. halve every gap whose two ends have different words, level by level
  let capped = false;
  for (let level = 0; level < 40; level++) {
    const mids: number[] = [];
    for (let i = 0; i + 1 < runs.length; i++) { const u = runs[i]!, v = runs[i + 1]!; if (v.x - u.x > floor && common(u.sig, v.sig).differ) mids.push((u.x + v.x) / 2); }
    if (!mids.length) break;
    if (count + mids.length > cap) { capped = true; break; }
    runs = runs.concat(mids.map((x) => go(x))).sort((u, v) => u.x - v.x);
  }
  let boundaries = 0;
  for (let i = 0; i + 1 < runs.length; i++) if (common(runs[i]!.sig, runs[i + 1]!.sig).differ) boundaries++;
  const T2 = Date.now();

  // 3. sign changes of f at the same M
  /** The M of run r in gap g nearest time t (−1 if none). */
  const pick = (r: Run, g: number, t: number) => { let best = -1, d = Infinity; for (let i = 0; i < r.gap.length; i++) if (r.gap[i] === g && Math.abs(r.t[i]! - t) < d) { d = Math.abs(r.t[i]! - t); best = i; } return best; };
  const zeroOf = (r: Run, i: number, unresolved: boolean, repaired = false): Zero => ({ x: r.x, gap: r.gap[i]!, f: r.f[i]!, half: r.t[i]!, b: r.xr[i]!, word: r.word.slice(0, r.gap[i]!), unresolved, repaired });
  /** Is r at rest at an M before time t? */
  const restsBefore = (r: Run, t: number) => { for (let i = 0; i < r.t.length; i++) if (r.t[i]! < t - 1e-9 && Math.abs(r.f[i]!) < 1e-9) return true; return false; };
  const zeros: Zero[] = [];
  let lost = 0;
  const refine = (g: number, prefix: string, a: number, fa: number, ta: number, b: number, fb: number, tb: number): Zero | "again" | null => {
    let side = 0, best: Run | null = null, bi = -1;
    for (let steps = 0; steps < 100; steps++) {
      const x = (a * fb - b * fa) / (fb - fa);
      if (!(x > a && x < b)) break;
      const r = go(x, g);
      if (r.word.length < g || r.word.slice(0, g) !== prefix) return null;
      const i = pick(r, g, ta + ((tb - ta) * (x - a)) / (b - a));
      if (i < 0) return null;
      best = r; bi = i;
      const fx = r.f[i]!;
      if (fx === 0 || Math.abs(fx) < 1e-12 || b - a < 4e-16 * Math.max(1, Math.abs(a))) break;
      if (fx * fb < 0) { a = b; fa = fb; ta = tb; b = x; fb = fx; tb = r.t[i]!; if (side === -1) fa /= 2; side = -1; }
      else { b = x; fb = fx; tb = r.t[i]!; if (side === 1) fa /= 2; side = 1; }
      if (a > b) { [a, b] = [b, a]; [fa, fb] = [fb, fa]; [ta, tb] = [tb, ta]; side = -side; }
    }
    if (!best) return null;
    if (restsBefore(best, best.t[bi]!)) return "again";
    const ok = Math.abs(best.f[bi]!) < 1e-9;
    if (!ok && !(Math.abs(b - a) < 1e-13 * Math.max(1, Math.abs(a)))) return null;
    return zeroOf(best, bi, !ok);
  };
  for (let i = 0; i + 1 < runs.length; i++) {
    const u = runs[i]!, v = runs[i + 1]!, len = common(u.word, v.word).len;
    for (let k = 0; k < u.gap.length; k++) {
      const g = u.gap[k]!;
      if (g > len) break; // gaps are in time order
      const l = pick(v, g, u.t[k]!);
      if (l < 0 || pick(u, g, v.t[l]!) !== k || !(u.f[k]! * v.f[l]! < 0)) continue;
      const z = refine(g, u.word.slice(0, g), u.x, u.f[k]!, u.t[k]!, v.x, v.f[l]!, v.t[l]!);
      if (z === null) lost++; else if (z !== "again") zeros.push(z);
    }
  }
  zeros.sort((u, v) => u.x - v.x);
  // 5. pair the two rest points of each orbit; solve for a missing one from where it should be
  const partner = (z: Zero, list: Zero[]) => {
    const want = reversed(z.word);
    let best: Zero | undefined, d = 1e-6;
    for (const q of list) if (q.word === want && Math.abs(q.x - z.b) < d) { d = Math.abs(q.x - z.b); best = q; }
    return best;
  };
  const solveAt = (z: Zero): Zero | null => {
    const want = reversed(z.word), g = z.gap, at = (x: number) => { const r = go(x, g); if (r.word.slice(0, g) !== want) return null; const i = pick(r, g, z.half); return i < 0 ? null : { r, i }; };
    let x0 = z.b, x1 = z.b + 1e-9, e0 = at(x0), e1 = at(x1);
    for (let k = 0; k < 30 && e0 && e1; k++) {
      const f0 = e0.r.f[e0.i]!, f1 = e1.r.f[e1.i]!;
      if (Math.abs(f1) < 1e-12 || f1 === f0) break;
      const x2 = x1 - (f1 * (x1 - x0)) / (f1 - f0);
      if (!Number.isFinite(x2) || Math.abs(x2 - z.b) > 1e-6) return null;
      x0 = x1; e0 = e1; x1 = x2; e1 = at(x2);
    }
    if (!e0 || !e1 || !(Math.abs(e1.r.f[e1.i]!) < 1e-9) || Math.abs(e1.r.xr[e1.i]! - z.x) > 1e-6 || restsBefore(e1.r, e1.r.t[e1.i]!)) return null;
    return zeroOf(e1.r, e1.i, false, true);
  };
  const self = (z: Zero) => Math.abs(z.b - z.x) < 1e-9 && z.word === reversed(z.word);
  let repaired = 0, unpaired = 0;
  for (const z of [...zeros]) {
    if (self(z) || partner(z, zeros)) continue;
    const s = z.unresolved ? null : solveAt(z);
    if (s) { zeros.push(s); repaired++; } else unpaired++;
  }
  zeros.sort((u, v) => u.x - v.x);
  const T3 = Date.now();
  // The orbits: each pair of rest points once (the end with the smaller x first).
  const orbits: Orbit[] = [], used = new Set<Zero>();
  for (const z of zeros) {
    if (used.has(z)) continue;
    used.add(z);
    const other = self(z) ? undefined : partner(z, zeros.filter((q) => !used.has(q)));
    if (other) used.add(other);
    const period = self(z) ? z.half : 2 * z.half;
    const o: Orbit = { a: z.x, b: self(z) ? z.x : z.b, word: z.word, bounces: z.gap, half: z.half, period, unresolved: z.unresolved || !!other?.unresolved, repaired: z.repaired || !!other?.repaired, along: NaN, off: NaN, closure: NaN };
    if (stability && !o.unresolved) Object.assign(o, traces(p, z.x, period));
    orbits.push(o);
  }
  const T4 = Date.now();
  return { masses, N, n, floor, runs: count, capped, boundaries, lost, zeros: zeros.length, unresolved: zeros.filter((z) => z.unresolved).length, repaired, unpaired, orbits, seconds: { scan: (T1 - T0) / 1000, refine: (T2 - T1) / 1000, zeros: (T3 - T2) / 1000, stability: (T4 - T3) / 1000 } };
}

/** T_along, and T_off only when T_along is not far outside (−2, 2). As stability.ts splitTraces
 *  (central differences of the flow over one period, block by block), with the off-the-line block
 *  skipped for orbits already unstable along the line (then off = NaN). */
export function traces(p: BrakeProblem, x: number, T: number, { h = 1e-6, tol = 1e-13, skip = 2.5 } = {}): { along: number; off: number; closure: number } {
  try {
    const y0 = freeFallStart(p.system, x, 0, p.energy).y0, yT = flow(p, y0, T, tol);
    const closure = Math.max(...Array.from(y0, (v, i) => Math.abs(yT[i]! - v)));
    const L = Math.hypot(y0[2]! - y0[0]!, y0[4]! - y0[0]!), V = Math.sqrt((-2 * p.energy) / p.masses.reduce((a, b) => a + b, 0));
    const blockTrace = (c: 0 | 1) => {
      let tr = 0;
      for (const base of [0, 6]) for (let i = 0; i < 3; i++) {
        const j = base + 2 * i + c, d = h * (base === 0 ? L : V), up = Float64Array.from(y0), dn = Float64Array.from(y0);
        up[j]! += d; dn[j]! -= d;
        tr += (flow(p, up, T, tol)[j]! - flow(p, dn, T, tol)[j]!) / (2 * d);
      }
      return tr;
    };
    const along = blockTrace(0) - 4;
    return { along, off: Math.abs(along) < skip ? blockTrace(1) - 4 : NaN, closure };
  } catch { return { along: NaN, off: NaN, closure: NaN }; }
}

/** stable / unstable / undecided (within `band` of ±2) / unresolved (too unstable to pin down) / failed. */
export const verdict = (o: { along: number; off: number; unresolved?: boolean }, band = 1e-3) => {
  if (o.unresolved) return "unresolved";
  if (!Number.isFinite(o.along)) return "failed";
  if (Math.abs(o.along) > 2 + band) return "unstable";
  if (!Number.isFinite(o.off)) return "failed";
  if (Math.abs(o.off) > 2 + band) return "unstable";
  return Math.abs(o.along) < 2 - band && Math.abs(o.off) < 2 - band ? "stable" : "undecided";
};

export const summary = (r: Found) => {
  const s = r.seconds, by = new Map<number, number>(), v = r.orbits.map((o) => verdict(o)), c = (k: string) => v.filter((q) => q === k).length;
  for (const o of r.orbits) by.set(o.bounces, (by.get(o.bounces) ?? 0) + 1);
  return `masses ${r.masses.join(":")}  N ${r.N}  n ${r.n}  floor ${r.floor}: ${r.runs} runs${r.capped ? " (CAPPED)" : ""}, ${r.boundaries} boundaries, ${r.zeros} rest starts (${r.unresolved} unresolved, ${r.repaired} repaired, ${r.unpaired} unpaired, ${r.lost} sign changes lost) → ${r.orbits.length} orbits; stable ${c("stable")}, undecided ${c("undecided")}, failed ${c("failed")}\n` +
    `  seconds: scan ${s.scan.toFixed(1)}, refine ${s.refine.toFixed(1)}, zeros ${s.zeros.toFixed(1)}, stability ${s.stability.toFixed(1)}\n` +
    `  orbits by bounces: ${[...by].sort((a, b) => a[0] - b[0]).map(([k, n]) => `${k}:${n}`).join(" ")}`;
};

if (import.meta.main) {
  const opt = (k: string, d: string) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
  const masses = opt("masses", "3,4,2").split(",").map(Number), N = Number(opt("N", "12")), floor = Number(opt("floor", "1e-6")), stab = !process.argv.includes("--nostab");
  const cmp = opt("compare", "");
  if (cmp) {
    let prev: Found | null = null;
    for (const n of cmp.split(",").map(Number)) {
      const r = search(masses, { N, n, floor, stability: false });
      console.log(summary(r));
      if (prev) {
        const has = (list: Orbit[], o: Orbit) => list.some((q) => q.word === o.word && Math.abs(q.a - o.a) < 1e-8);
        const lost = prev.orbits.filter((o) => !has(r.orbits, o)), gained = r.orbits.filter((o) => !has(prev!.orbits, o));
        console.log(`  against n = ${prev.n}: ${gained.length} new, ${lost.length} no longer found`);
        for (const o of [...gained.map((o) => ["+", o] as const), ...lost.map((o) => ["−", o] as const)].slice(0, 12)) console.log(`    ${o[0]} a ${o[1].a.toFixed(9)} b ${o[1].b.toFixed(9)} half ${o[1].half.toFixed(5)} ${o[1].word}`);
      }
      prev = r;
    }
  } else {
    const r = search(masses, { N, n: Number(opt("n", "1000")), floor, stability: stab });
    console.log(summary(r));
    const list = process.argv.includes("--list") ? r.orbits : r.orbits.filter((o) => !["unstable", "unresolved"].includes(verdict(o)) && stab);
    for (const o of list) console.log(`  ${verdict(o).padEnd(10)} a ${o.a.toFixed(10).padStart(13)}  b ${o.b.toFixed(10).padStart(13)}  period ${o.period.toFixed(6).padStart(10)}  T_along ${o.along.toFixed(5).padStart(12)}  T_off ${o.off.toFixed(5).padStart(10)}  ${o.repaired ? "R " : "  "}${o.word}`);
  }
}
