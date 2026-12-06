// The collinear centres of the 1/q island chains of the 8:8:9 island (NOTES.md §9), and their split
// stability. Part 1: rest at x on the axis, at rest again (ẋ′ = 0) at crossing 2q; scan ẋ′ over x and
// refine sign changes by secant. Part 2: split traces (mass-survey/stability.ts) of the orbits found.
// Masses and search ranges are written in below (8:8:9; q = 9, 10, 11 on the collar at x ≈ 0.083 … 0.092).
//   node slop/prototypes/section/chains.ts
// (Run 2026-12-06; was scratch chains889.ts + chains889b.ts.)
import { sectionRun } from "../../../src/sections/brake-342.ts";
import { BrakeProblem } from "../periodic-newton/general.ts";
import { majorReturns } from "../mass-survey/collinear.ts";
import { splitTraces } from "../mass-survey/stability.ts";
const M = [8, 8, 9];
const g = (x: number, n: number) => { const r = sectionRun(x, 0, n, { masses: M }); return r.points.length > n ? r.points[n]![2] : NaN; };
for (const [q, lo, hi] of [[9, 0.0825, 0.0860], [10, 0.0865, 0.0895], [11, 0.0895, 0.0920]] as const) {
  const n = 2 * q, xs: number[] = [];
  for (let x = lo; x <= hi + 1e-12; x += 0.0001) xs.push(+x.toFixed(6));
  const v = xs.map((x) => g(x, n));
  for (let k = 0; k + 1 < xs.length; k++) {
    if (!(v[k]! * v[k + 1]! < 0)) continue;
    let a = xs[k]!, b = xs[k + 1]!, fa = v[k]!, fb = v[k + 1]!;
    for (let it = 0; it < 60 && Math.abs(b - a) > 1e-14; it++) { const c = b - (fb * (b - a)) / (fb - fa); const fc = g(c, n); if (fc * fb < 0) { a = b; fa = fb; } else fa /= 2; b = c; fb = fc; }
    const r = sectionRun(b, 0, n, { masses: M }), p = r.points;
    const back = p[n]!, mid = p[q]!;
    console.log(`1/${q}: x = ${b.toFixed(10)}  ẋ′(${n}) = ${fb.toExponential(1)}  back at ${back[0].toFixed(6)}  half-way (crossing ${q}) at ${mid[0].toFixed(6)} ẋ′ ${mid[2].toExponential(1)}`);
  }
}

// Part 2: the orbits found above (rest points to 10 digits), and the centre.
const p = new BrakeProblem([0.32, 0.32, 0.36]);
for (const [q, x] of [[1, 0.07095], [9, 0.0841724222], [10, 0.0880011256], [11, 0.0905807352]] as const) {
  const n = 2 * q, r = majorReturns(p, x, 0, n, { frac: 0 });
  const T = r.times[n - 1]!;
  console.log(`1/${q}: x ${x}  crossing ${n} at ${r.points[n - 1]![0].toFixed(6)} ẋ′ ${r.points[n - 1]![2].toExponential(1)}  T = ${T.toFixed(4)}`);
  const s = splitTraces(p, x, T);
  console.log(`   along ${s.along.toFixed(4)}  off ${s.off.toFixed(4)}  closure ${s.closure.toExponential(1)}  → ${Math.abs(s.along) < 2 ? "stable" : "UNSTABLE"} along, ${Math.abs(s.off) < 2 ? "stable" : "UNSTABLE"} off`);
}
