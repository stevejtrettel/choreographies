# Mass survey: where are there islands? (prototype)

Started 2026-11-25. The 3:4:2 island sits around one orbit, the collinear brake orbit P (Hristov's
"linearly stable progenitor"); almost every island orbit winds around it (half period = k × P's).
So: for every mass ratio, find the collinear brake orbits, then their stability in the plane. The
stable ones are where islands can be; for those, come back with the decay map and the shotgun
(`../periodic-newton/`).

Setup as in periodic-newton: A (m1) at (−½, 0), B (m2) at (½, 0), C (m3) at (x, y), all at rest,
E = −M^{5/3}/2 (times in crossing times). On the line (y = 0) the motion stays on the line; the
regularized integrator passes through the collisions. C is the middle body, so the mass triangle
with C in the middle covers every choice of middle body. Swapping m1 ↔ m2 mirrors x → −x.

## 1. The collinear finder (`collinear.ts`), 2026-11-25

A collinear brake orbit: f(x) = ẋ′ at the first return = 0 (ẏ′ = 0 by symmetry). One equation, one
unknown: scan x on [−0.49, 0.49] (201 points), refine each sign change by bracketed secant
(Illinois); a sign change where |f| does not go to 0 is a jump.

**Only major peaks of I count as returns** (I > 0.6 I(0)). With every peak counted, f jumped next
to the equal-mass Schubart orbit: at x ≈ −0.0863 a small extra maximum of I is born at t ≈ 0.92,
between the rest and the first collision, and "the first return" switches to it (f: +0.017 →
−3.3). A return to rest is near the orbit's largest I; the extra peaks are lower.

Checks:
- 3:4:2: P at x = 0.07700356293284 (the handoff's value, all digits), half period 1.77894476749.
- 4:3:2 (m1 ↔ m2): the same zeros with x → −x.
- 1:1:1: the zeros in ± pairs, as the symmetry requires. Schubart's orbit: ±0.08865374973301
  (at rest at x, then at −x), half period 1.79599557126. Not yet checked against a literature value.

**Many collinear brake orbits, not one.** 3:4:2 has 13 zeros on [−0.49, 0.49]; they pair up as
the two ends of one orbit (same half period, e.g. −0.0447 and 0.00004 at 1.42425; −0.2137 and
−0.1738 at 1.95901). P's other end is itself.

## 2. The first grid (`survey.ts --h=0.02`): exploratory only

Run 2026-11-25 with the 8-direction nudge test. Not to be trusted as is: the stability is mixed
(along and off the line together), the major-peak threshold 0.6 is a heuristic, and nothing is
checked against the literature. The clean search is planned in `docs/plans/collinear-search.md`
(continuation instead of peak counting; exact split stability; Hénon 1977 as the benchmark).

## 3. Exact stability, split along / off the line (`stability.ts`), 2026-11-25

On the line the monodromy (12 × 12, Cartesian) is block diagonal: x components (along) and y
components (off) do not mix. Each 6 × 6 block has 4 trivial multipliers and one pair, so its trace
is 4 + T (T = λ + 1/λ; stable ⇔ |T| < 2). The two traces come from central differences of the
regularized flow over one period (12 directions, 24 runs, ~33 ms).

Check, P at 3:4:2: T_along = −0.7319697, T_off = 1.7931621 for h = 1e-5 … 1e-7, against the Lemaître
variational equations (floquet NOTES §4) −0.73196972, 1.79316205. The labels agree with section/
NOTES (ν = 0.3096 in-line, 0.0730 transverse).

**The motion stays exactly on the line.** With y = 0 at the start, every y component stays exactly 0
(not 1e-16: 0) over t ≤ 50 (8 000–20 000 steps, collisions included) at 3:4:2, 1:1:1, 0.84:1.96:0.2.
So the planar regularized integrator is an exact collinear integrator here; one f(x) costs 1–5 ms,
a whole triple 0.5–4 s. A dedicated 1D integrator would buy a small factor; not worth it now.

Period: the half period if the orbit is at rest again at its own start (a = b), else twice it.

## 4. The literature is about a different orbit (2026-11-25)

Hietarinta & Mikkola 1993 (chao-dyn/9304001; masses (m1, m0, m2) = (1−a−b, 1+2a, 1−a+b), m0 the
middle) map the **along-the-line** stability of **Schubart's orbit**: stable at equal masses (near
the 1:2 edge), unstable at (0.9, 1, 1.1), near 1:3 at (0.6, 1.8, 0.6), stable at (0.84, 0.2, 1.96).
The planar question is Hénon, Cel. Mech. 15, 243 (1977), "stable domains cover nearly half of the
mass diagram" (paywalled; not read).

`benchmarks.ts` takes the shortest collinear brake orbit as Schubart's and disagrees (e.g. equal
masses: T_along = 18.9). The reason: **Schubart's orbit is generally not a brake orbit.** Its
symmetry points are the collisions (one body at rest, the colliding pair reversing), not a moment
when all three are at rest. Our search finds only orbits through a total rest, which is what free
fall needs. So these benchmarks do not apply; whether P is Schubart's orbit at 3:4:2 is open.

## 5. The survey with exact stability (`survey.ts`, `map.ts`), 2026-11-25

0.02 grid, 600 triples (m1 ≤ m2), 259 s on 8 cores: 4347 collinear brake orbits; 203 stable along,
1080 stable off, **48 stable both ways, in 34 triples**. (The 8-direction nudge test of §2 had
129: too lenient.) Map: `output/mass-survey/survey-h0.02-split.svg`.

- Off the line only (orange): most of the upper triangle (heavy middle body).
- Along only (blue): scattered near the bottom (light middle body).
- **Stable both ways (green): two thin horizontal bands and the top corner**, each band a single grid
  row, so thinner than 0.02 in m3:
  - **m3 = 0.40** (just above equal masses): the most stable orbits of the survey. (0.26, 0.34, 0.40):
    rest at −0.0801 and 0.1321, period 3.788, T_along −0.13, T_off −0.34 (margin 1.66). Also (0.28,
    0.32, 0.40), (0.30, 0.30, 0.40) (rest at ±0.1087).
  - **m3 = 0.22, P's row**: 3:4:2 and 4:3:2 lie on it. Stable from (0.28, 0.50) to (0.36, 0.42),
    period ≈ 1.77, rest at x ≈ 0.066 … 0.081. Below it, (0.26, 0.54, 0.20) etc. at period 1.45–1.63.
    A second orbit at (0.36, 0.42, 0.22): rest at −0.227, period 2.26, both T ≈ 1.
  - **m3 ≥ 0.82** (tiny outer masses): many, all with T_off within 0.07 of 2: barely stable.

## 6. The two bands refined (`survey.ts --m3=…`), 2026-11-25

m3 in steps of 0.005, m1 in steps of 0.01 (m1 ≤ m2). Files `output/mass-survey/survey-band{22,40}.{json,log,svg}`.

**Lower band, m3 = 0.14 … 0.28** (1135 triples, 306 s): stable both ways for m3 = 0.145 … 0.225
(none above 0.225); widest at m3 = 0.215 … 0.22 (11–13 of 39 triples). Mostly P's family (rest
x ≈ 0.02 … 0.08, a = b). Best:
- (0.220, 0.595, 0.185): rest x = 0.03429, period 1.502, T = −0.094, −0.150 (margin 1.85);
- (0.230, 0.580, 0.190), (0.210, 0.610, 0.180), … all P-like, periods 1.36 … 1.63;
- a different orbit: (0.26, 0.55, 0.19), rest x = −0.33029, period 2.339, T = −0.22, −0.55.

**Upper band, m3 = 0.32 … 0.46** (874 triples, 70 s): stable both ways for m3 = 0.36 … 0.41. One
family: two different rest points (a ≈ −0.06 … −0.11, b ≈ 0.11 … 0.15), period ≈ 3.77 … 3.81. Best:
- (0.26, 0.35, 0.39): rest at −0.05577 and 0.14620, period 3.767, T = 0.084, −0.047 (margin 1.92);
- (0.26, 0.34, 0.40), (0.29, 0.305, 0.405), (0.28, 0.315, 0.405): margins 1.58 … 1.66.

Next: decay maps around the best of each band, to see whether islands sit around them.

## 7. Islands around the stable orbits (`islands.ts`, `islandmap.ts`), 2026-11-25

Linear stability does not say how big the island is: c1 = (0.26, 0.35, 0.39), the most stable orbit
(margin 1.92), has a small island; c2 = (0.22, 0.595, 0.185) a big one (first decay maps,
`output/decay-map/mass-c{1,2}`, spacing 0.002, tmax 300). So: measure it.

Score = fraction of the starts within 0.02 of the rest point (x, 0) that survive 300 τ (decay map of
(x ± 0.03, 0 … 0.03), spacing 0.002). Calibration, P at 3:4:2: 0.64 (106 of 166). Background (whole
triangle, spacing 0.01, 300 τ): 4–10% survive at 3:4:2, 0.22:0.595:0.185, 0.32:0.32:0.36,
0.04:0.04:0.92, so a score near 1 is a real island.

149 stable orbits (from §5, §6, repeats removed), 48 min: 89 with score > 0.5, 22 at 0.3–0.5, 29 at
0.1–0.3, 9 below 0.1. Map: `output/mass-survey/islands.svg`.
- **P's band is an arc** through 3:4:2 and 4:3:2, curving to smaller m3 toward both ends, with islands
  along it.
- **A funnel just above equal masses**, around (0.32, 0.32, 0.36): score 1.00 at both rest points.
- **The heavy-middle corner** (m3 ≥ 0.82): scores 1.00. Two light bodies around a heavy one, close to
  two Kepler orbits.

**The near-equal-mass island, (0.32, 0.32, 0.36)** = 1 : 1 : 1.125. Fine decay map
(`output/decay-map/island-323236`, x 0 … 0.17, y 0 … 0.07, spacing 0.001, 1000 τ, 7.5 min):
**3851 survivors** (31.7% of the window), against 587 for the 3:4:2 island at the same spacing and
tmax. It spans x ≈ 0.05 … 0.15, y up to ≈ 0.04, around the stable orbit with rest points 0.0710 and
0.1238 (period 3.697, T_along 1.37, T_off 1.50). Equal masses have almost no stable free-fall orbits
(Hristov et al.); a middle body 12% heavier gives an island ~6× the size of 3:4:2's.

## 8. Newton in the near-equal-mass island (`shotgun.ts`), 2026-11-25

`shotgun.ts --masses=0.32,0.32,0.36 --decay=island-323236 --K=12`: the general-mass version of
periodic-newton/shotgun.ts (BrakeProblem.newton; no paths saved). 3851 survivors × 12 = 45 012 guesses,
28 min: 33 982 converged, 2138 not converged, 8892 stopped; 584 distinct orbits (dedupe does not yet
merge the x → −x mirror, a symmetry here since m1 = m2). `output/mass-survey/shotgun-island-323236.{json,log}`.

Rest points with |x| in 0.04 … 0.16 at both ends ("in the island"): 47 (with x-mirror repeats).
- **The central orbit**: k = 1, rest at 0.07095 and −0.12379 (and its mirror), half period 1.8487,
  over 2000 hits.
- **Every other island orbit has half period = a whole number × 1.8487** (5.001, 6.001, 7.001, 8.001,
  9.001, 10.001, 11.002, 12.002): orbits winding around the central one, as at 3:4:2.
- **Mostly collinear**: only 5 (3 up to mirrors) leave the line, at k = 11, 12, e.g. rest at
  (0.13261, 0.04589) and (−0.15015, 0.02133), half period 20.3364. At 3:4:2 most island orbits were
  planar. Not yet looked into; their stability is not computed.

Not done: stability of these orbits, K > 12, the island page for these masses.

## 9. P's family by continuation (`family.ts`), 2026-12-05

Instead of finding every collinear orbit at every triple, follow one family: from 3:4:2 (P, rest at
x = 0.077), solve each lattice neighbour by a secant on f started at the (extrapolated) neighbour's x,
accepted only if it converges within 0.03 of the prediction, returns to rest at its own start, and
has a half period within 0.15 of the prediction; then the exact split stability. Cheap: 4 s at
h = 0.02, 58 s at 0.005, 243 s at 0.0025 (one core). At 0.02 the traces agree with §5's survey
wherever both found P (142 triples), and P is found at 15 triples the scan missed.

h = 0.0025 (`output/mass-survey/family-P-h0.0025.json`): P's family at 11 795 triples (m1 ≤ m2), lost
at 597. Stable along 1113, off 3896, **both 484**: m3 = 0.135 … 0.233, m1/m2 = 0.19 … 0.89. So the
stable-both-ways set is **two arcs that stop short of equal outer masses** (no m1/m2 above 0.89).
Along: one thin arc from corner to corner through 3:4:2 and 4:3:2. Off: a broad band above it
(m3 ≈ 0.25 … 0.35) and a thin arc just below, which crosses the along arc: "both" is that crossing.
Most stable: 0.225 : 0.5875 : 0.1875, rest x = 0.036, T = −0.14, −0.04. Near 3:4:2 (0.3325, 0.445,
0.2225): T = −0.66, 1.81.

Caveat: where the family is "lost" (grey) depends on the step (the boundary moved between h = 0.005
and 0.0025 near equal masses): there the orbit changes fast or folds, and the walk stops. The green
set is the same at both steps. Figure: `figures/mass-triangle-p.ts [--zoom=0.42]`.

**The other families (h = 0.0025, `--b` for orbits with two rest points).** Seeds from §5–6.
- `Pmirror`: P's twin, at rest nearer the lighter outer body (seeded at equal outer masses with −x):
  6079 triples, **never stable both ways**.
- `upper`: two rest points (−0.0558, 0.1462 at 0.26 : 0.35 : 0.39): 2629 triples, stable both ways at
  298, m3 = 0.36 … 0.41; margin median 0.68, best 1.92 (very stable).
- `cornerPlus`, `cornerMinus` (x ≈ ±0.11 at 0.04 : 0.06 : 0.90): ~20 000 triples each, sharing most
  orbits (one family, reached both ways). Stable both ways for m3 ≳ 0.79, but only barely: margin
  median 0.026, at most 0.067 (T_off just under 2).
So the three stable regions of §5 are three families: P's arc, the near-equal funnel, the corner.
Figure: `figures/mass-triangle-families.ts`.

## 10. Longer orbits: at rest again at the 2nd or 3rd major return (2026-12-05)

`survey.ts --k=2|3` (0.02 grid; the k = 1 orbits dropped): k = 2, 5871 orbits, 7 stable both ways in
6 triples (563 s); k = 3, 8604 orbits, 20 in 14 triples (795 s). Outside the corner, all sit just above
equal masses, m3 ≈ 0.36 … 0.42. Followed by `family.ts --k=…` at h = 0.0025:
- `k3a` (rest at 0.0655, a = b, at 0.22 : 0.40 : 0.38): stable both ways at 285, m3 0.352 … 0.427,
  m1/m2 0.34 … 0.61, margin up to 1.80.
- `k3b` (rest at −0.111, at 0.24 : 0.36 : 0.40; `k3c` from another seed is the same family): 159,
  m3 0.36 … 0.425, m1/m2 0.42 … 0.82, margin up to 1.87.
- `k2a` (−0.121 → 0.214, at 0.22 : 0.38 : 0.40): 56, thin arcs, m1/m2 0.34 … 0.66.
- `k2b` (0.076 → 0.144, at 0.30 : 0.32 : 0.38): 250, the **same masses as `upper`** (its stable set
  lies inside upper's), a different orbit; perhaps born from it (not checked).
So the 3-return families add two wings on either side of the near-equal funnel, reaching to
m1/m2 ≈ 0.34; nothing new near P's arc or elsewhere. The k = 2, 3 corner orbits are marginal like
the corner family (not followed). Figure: `figures/mass-triangle-families.ts [--crop=0.3,0.7,0.3,0.46]`.

## 11. How big is the stable segment on the line? (`segment.ts`), 2026-12-05

For each followed family, in each 0.01 bucket of (m1, m3), the most stable orbit there (309 samples):
from its rest point a, step 0.002 out along the line each way while the rest start stays bound for
2000 major returns, then bisect to 0.00025. Twice: on the line (y = 0) and a step δ = 1e-4 off it (the
island's footprint). 61 min on 10 cores. Check, 3:4:2: line 0.0490 … 0.0988, footprint 0.0648 … 0.0868
(the island survey's numbers). `output/mass-survey/segments.json`; figure `figures/mass-segments.ts`.

Footprint length (median / max): P's arcs 0.017 / 0.040 (smallest near 3:4:2, 0.02; growing toward
the arcs' ends); `upper` 0.016 / 0.067, the max at 0.3175 : 0.32 : 0.3625 next to 8 : 8 : 9 (the
funnel's tip has by far the biggest islands; its edges small); `k2b` 0.012 / 0.043; `k3a` 0.008 / 0.011,
`k3b` 0.005 / 0.026, `k2a` 0.002 / 0.005 (the wings: small); the corner 0.046 / 0.060, big despite
the marginal linear stability. On the line the segments are the same except for P's (line median
0.050 against footprint 0.017: P's collinear tori reach much further than its island).
Caveats: the segment ends at the first escape (a resonance gap that escapes cuts it short); δ fixed at
1e-4 (the corner's marginal stability may need a larger δ to show); 2000 returns.
- The corner rerun at δ = 1e-3 (`segments-corner-d1e-3.json`, 36 min): the same footprints (median
  0.046, max 0.060; none shrank more than a few %), equal to the on-line segment. With the off-line
  trace at 1.94 … 2.00, motion off the line grows or turns too slowly to escape within 2000 returns at
  this size: in the corner the footprint only shows the line segment. A real thickness needs a much
  bigger δ (~1e-2) or a test of whether y grows. (3:4:2 check at δ = 1e-3: footprint 0.0648 … 0.0860.)

## 12. The full triangle at 0.005 (2026-12-06)

`survey.ts --h=0.005`: 9900 triples, 26 min on 10 cores → `output/mass-survey/survey-h0.005-split.{json,svg}`.
74,966 collinear brake orbits; **785 stable both ways, in 565 triples.** The picture of §5 sharpens:
- The **m3 ≈ 0.22 band is an arch**, not a row: it runs through 3:4:2 and 4:3:2 and bends down to
  the sides (m3 = 0.225 at the top, down to 0.14 at m1 = 0.145), thin, with darker (more margin)
  points along its crest. Two stray points lower down, e.g. (0.415, 0.465, 0.12).
- The **m3 ≈ 0.40 patch** is a small inverted triangle just above equal masses (m3 = 0.36 … 0.41, 78 triples).
- The **top corner** (m3 ≥ 0.795) is stable both ways throughout, barely (T_off near 2, §5).
- 906 triples have no collinear brake orbit found: near one light outer body with m3 ≈ 0.4–0.5
  (white notches on both sides).

## 13. Zooms at 0.001 (2026-12-06)

`survey.ts --m3=… --h3=0.001 --m1=lo,hi --h1=0.001 --name=…` (new `--m1` option), drawn by
`map.ts <file> --zoom [--mirror]` (new: frames just the surveyed triples).
- `zoom889`: m3 0.355 … 0.415, m1 ≥ 0.24; 4163 triples, 127 s; 1859 stable both ways. The patch is a
  wide inverted triangle (a darker outer rim, a lighter inner triangle, separated by a thin
  off-only gap), with 8:8:9 at its bottom tip, where it narrows to a point near equal masses.
- `zoom234`: m3 0.20 … 0.23, m1 0.23 … 0.39; 5,000 triples, 602 s; 2319 stable both ways. P's band is
  a broad diagonal green ribbon here, darker (more margin) along a thin lower strand; 3:4:2 lies in
  its lighter upper part. It runs out of the frame at both ends.

## 14. Islands around the most stable points of the zooms (2026-12-06)

Rough section surveys (`section/survey.ts run island-<n> --pass=1 --h=0.001 --crossings=2000
--masses=… --x0=a,b --every=2|1`, box ±0.04 around a rest point, y 0 … 0.04), each rest point of
the orbit separately (the orbit alternates between a and b; the slice through rest starts can show
an island at one and not the other). Bound starts out of 3240:

| name | masses | margin | around a | around b |
|---|---|---|---|---|
| p1 | 0.26, 0.35, 0.39 | 1.92 | 91 | 47 |
| p2 | 0.289, 0.309, 0.402 | 1.74 | 582 | 556 |
| p4 | 0.272, 0.346, 0.382 | 1.55 | 63 | 31 |
| b1 | 0.296, 0.501, 0.203 | 1.94 | 1 (a = b) | — |
| b2 | 0.335, 0.449, 0.216 | 1.90 | 0 | 9 |
| b4 | 0.321, 0.472, 0.207 | 1.87 | 0 | 0 |
| b5 | 0.254, 0.546, 0.200 | 1.55 | 496 (a = b) | — |

Where each orbit lands was checked first (6 crossings from (a, 1e-6)): p1, p2, p4, b2, b4 alternate
a, b, a, …; b1, b5 return to a every crossing (y changes sign). Exact runs (folders
output/section/survey/island-<name>, figures figures/out/island-<name>-{drift,escaper}):
```
run() { node slop/prototypes/section/survey.ts run island-$1 --pass=1 --box=<a−0.04>,<a+0.04>,0,0.04 \
          --h=0.001 --crossings=2000 --masses=$2 --x0=$3,$4 --every=$5 --workers=10 --hours=2; }
run p1 0.26,0.35,0.39 -0.05577 0.14620 2       run p1b 0.26,0.35,0.39 0.14620 -0.05577 2
run p2 0.289,0.309,0.402 -0.10337 0.11465 2    run p2b 0.289,0.309,0.402 0.11465 -0.10337 2
run p4 0.272,0.346,0.382 -0.04606 0.15143 2    run p4b 0.272,0.346,0.382 0.15143 -0.04606 2
run b1 0.296,0.501,0.203 -0.29275 -0.29275 1
run b2 0.335,0.449,0.216 -0.13396 -0.08317 2   run b2b 0.335,0.449,0.216 -0.08317 -0.13396 2
run b4 0.321,0.472,0.207 0.19310 0.21327 2     run b4b 0.321,0.472,0.207 0.21327 0.19310 2
run b5 0.254,0.546,0.2 0.04758 0.04758 1
```
(the "b" runs box around the second rest point). Each took 10 s … 2 min.

**Linear margin does not predict island size**: the two largest margins (b1, p1) have almost none.
Refined at 5e-4 (`island-p2-fine`, `island-b5-fine`, figures/out/island-*-fine-drift):
- **p2**: a long thin tongue of tori tilted to the left, ~0.006 wide, from y ≈ 0.02 past y = 0.09 (out
  of the box), in a wider chaotic sticky sleeve; near the axis only thin torus threads.
- **b5**: x 0.033 … 0.061, up to y ≈ 0.03; tori in the lower lobes, chaotic between, a small
  satellite at (0.044, 0.021).
  Fine runs: `island-p2-fine` (box −0.116 … −0.090 × 0 … 0.09, h 5e-4, 6.6 min), `island-b5-fine`
  (0.028 … 0.066 × 0 … 0.036, 5e-4, 5 min), same masses/x0/every as above.
- **p2 followed up** (`island-p2-up`, box x −0.145 … −0.100, y 0.085 … 0.18, 5e-4, 1.2 min): the torus
  strip ends at y ≈ 0.09 (a last thread at (−0.114, 0.087)); its chaotic sleeve goes on as a curved
  hook to (−0.124, 0.107); nothing bound above. So the tori run from y ≈ 0.02 to 0.09, ~0.006 wide,
  tilted from x ≈ −0.103 to −0.114, pinched at y ≈ 0.065. **Whole strip in one picture:**
  `island-p2-tall` (box −0.13 … −0.09 × 0 … 0.11, 5e-4, 17 820 starts, 7 min) →
  figures/out/island-p2-tall-drift.

## 15. Ranking by island size (`footprint.ts`, 2026-12-06)

Score: of a 5 × 10 grid of rest starts next to each rest point (x = c ± 2·0.005, y = 0.004 … 0.04),
how many stay bound for 1000 crossings; best over the rest points. Calibration: 8:8:9 44, p2 28,
b5 21, 3:4:2's P 18, p1 4, b1 0, matching the island pictures. `map.ts --footprint=…` colours by it
(`survey-*-footprint.svg`). zoom889 (486 orbits, every 2nd grid point) 19 min, zoom234 (618) 10 min,
the 0.005 triangle (785) 21 min.
- **zoom889**: the big islands are in the inner triangle above 8:8:9 and in a band across the outer
  rim (m3 ≈ 0.40); the rim's high-margin lower edges score low. 84 orbits score ≥ 45. Rescored with
  a grid 2.4 × wider (`zoom889top`, dx 0.012, dy 0.01): best **(0.316, 0.316, 0.368), symmetric
  orbit at ±0.10013, 43**; then m3 0.37 … 0.38 near equal m1, m2 (34–36); next to 8:8:9 (0.318,
  0.318, 0.364) 33.
- **zoom234**: at most 32 (P-like orbits along the top edge, e.g. (0.32, 0.454, 0.226) at 0.07727;
  b5's family at the far right end, 31).
- **The top corner** (m3 ≳ 0.8) scores 50 everywhere: two light outer bodies on nearly Kepler orbits
  about a heavy middle one, bound in any case. Not an island in the interesting sense.
- Command: `footprint.ts zoom889 zoom234` (skip 2), then `footprint.ts h0.005-split --skip=1`; the
  calibration orbits were run from a throwaway survey file. The rescoring: `zoom889top` = the 84
  orbits scoring ≥ 45, written as a survey file, `footprint.ts zoom889top --skip=1 --dx=0.012 --dy=0.01`.
  Maps: `map.ts output/mass-survey/survey-zoom889.json --zoom --mirror
  --footprint=output/mass-survey/footprint-zoom889.json` (and zoom234 without --mirror; the full
  triangle without --zoom).
- **Checked by pictures** (lattice 7e-4, 2000 crossings, `island-f1/f2/f3`; f1, f2 box
  −0.15 … −0.05 × 0 … 0.06, --x0=±a --every=2; f3 box 0.04 … 0.115 × 0 … 0.05, --every=1): f1 (0.316, 0.316, 0.368)
  and f2 (0.312, 0.312, 0.376) score high because of a **huge sticky chaotic sea** (bound for 2000
  crossings across x ≈ −0.135 … −0.073), with only a thin column of tori (~0.005 wide) at the orbit.
  f3 (0.32, 0.454, 0.226), P-like at 0.07727: a clean island ~0.02 wide, tori up to y ≈ 0.04, like
  2:3:4's. **So the score counts sticky chaos as island**; a better score would count only starts
  with low frequency drift (tori).
- **Not done** (next, if wanted): rescore with only tori counted (drift < −7 from the frequency
  analysis, as survey.ts summarize), ~1 h for both zooms; then pictures of the top few.
