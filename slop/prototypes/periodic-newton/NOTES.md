# Periodic brake orbits by Newton (prototype)

Started 2026-11-24, rebuilding the search from the ground up (the earlier version is
`src/refine/brake-orbit.ts` + `slop/brake-search.ts`; nothing here imports it).

Setup: masses 3:4:2, A = 3 at (−½, 0), B = 4 at (½, 0), C = 2 at (x, y), all at rest, scaled
to E = −M^{5/3}/2 (times in crossing times). If the bodies are at rest again at time t, time
reversal retraces the motion: the orbit is periodic with period 2t.

## 1. The equations

Unknowns (x, y, t). Rest at time t means v = 0: 6 numbers, but zero momentum and zero angular
momentum leave 3 independent ones. With angular momentum 0, the motion is size change plus
shape change, so v = 0 exactly when İ = 0 and ż = 0 (z = the shape: C's position with A, B
moved back to (−½, 0), (½, 0)). This also holds when the bodies are in a line.

    G(x, y, t) = (Re ż, Im ż, İ/(2I))  at time t        (all in 1/time)

G is evaluated by integrating (switching Levi-Civita, tol 1e-13). `g.ts`.

Check (`check-g.ts`), at Hristov's orbits with t = half his period: |G| = 6e-10 (H1),
8e-10 (H2), the floor from integration error. Off by dt in time, |G| ≈ 2.5 dt.

## 2. Step h for the nearby starts

∂G/∂x, ∂G/∂y by [G(+h) − G(−h)] / 2h (`step-size.ts`). At H1 and H2 the columns agree to
~1e-7 (relative) for h = 1e-6 … 1e-7, drift for larger h, turn noisy below 1e-8.
**h = 1e-6.**

## 3. Observation: ∂İ/∂x = ∂İ/∂y = 0 at a rest point

The third row of the Jacobian, ∂(İ/2I)/∂(x, y), comes out ~1e-7, noise. This is exact.
The variation from scaling a solution (q → λq, t → λ^{3/2} t) and the variation from moving
the start have a constant symplectic product. It is 0 at t = 0 (both have v = 0). At a rest
point it equals −½ dİ (using dU = 0 from fixed energy). So dİ = 0 there.

So at a solution the Jacobian is

    [ ∂ż/∂x  ∂ż/∂y  ∂ż/∂t ]
    [   0      0     Ï/2I ]

The İ equation fixes t alone. The two ż equations fix (x, y), and they need the 2×2 block
∂ż/∂(x, y) to be invertible.

In words: nudge the start of an orbit that is at rest at time t. At time t the nudged orbit
has a small velocity, but it changes only the shape, not the size. Equivalently, the time when
I peaks moves only to second order.

## 4. The 2D formulation (decided 2026-11-24)

The section is the peaks of I (İ = 0 going from + to −). The start, at rest, is on it at t = 0.
The k-th return to the section is the k-th peak of I. There the section point is
(x′, y′, ẋ′, ẏ′): the shape and the shape velocity.

    H_k(x, y) = (ẋ′, ẏ′) at the k-th return of the rest start (x, y).

A zero of H_k is a periodic brake orbit: at the k-th return it is at rest (İ = 0 and ż = 0),
at the shape (x′, y′), its other end. The half period is the time of that return. In the section,
rest starts are the 2D plane ẋ′ = ẏ′ = 0, and we want the starts whose k-th return lands
back on that plane.

Why t can be dropped: by §3, at a solution the peak time t*(x, y) has zero gradient. So the
2×2 Jacobian of H_k there equals the ż block of the 3×3 Jacobian, and Newton behaves the same.

k is not known in advance. Each k = 1 … K is its own problem; one integration through K
returns gives a guess for every k. Known: P has k = 1, H1 has k = 7, H2 has k = 8 (14 and 16
section points per period). The k-th peak moves continuously with the start, so k stays fixed
while Newton moves (x, y).

Check (`check-h.ts`, 2026-11-24):

| | k | \|H_k\| | other end (x′, y′) |
|---|---|---|---|
| H1 | 7 | 3e-12 | (0.0773074666, −0.0142902207), its mirror image |
| H2 | 8 | 4e-12 | (0.0662164867, 0.0103622856) |

This is 200× smaller than G at Hristov's t (§1). That floor came from t: rounding his t to
a double is off by ~1e-10, and G grows ≈ 2.5 dt. At returns k ± 1 the section points are the
same shape with opposite shape velocity. That is the motion retracing itself after the rest.

Plan:
1. H_k (`h.ts`) and a check at H1 and H2. Done.
2. Near H1 (k = 7), draw the curves ẋ′ = 0 and ẏ′ = 0 on a grid of starts. Done (§5).
3. Newton in 2D. Done (§6).
4. Later: the shotgun over the island, every grid start and every k ≤ K.

## 7. The shotgun (plan, 2026-11-24; not run)

**Starts.** The island's survivors in `data/decay/island-342.json` (code 3 = no escape by 1000τ):
587 starts at spacing 0.001. Each start (x, y) and each k = 1 … K is one guess. K = 12 to begin.

**Cost.** One integration through K returns ≈ 12 ms. Newton: 3–6 steps of 5 integrations. So
~0.25 s per guess, 587 × 12 ≈ 7000 guesses, about 4 min on 8 cores.

**Per guess.** Run Newton (§6). Record the converged start, k, |H|, the other end (x′, y′),
and the half period (time of the k-th return). Guesses that fail (the run stops, or Newton
doesn't converge in 15 steps) are counted, not discarded silently.

**One orbit, many hits.** The same orbit turns up in several ways:
1. *From either end.* Its other end is also a rest start with the same k. An orbit is the
   pair {start, other end}.
2. *Mirror image.* Mirroring y → −y gives the same motion. {a, b} and {ā, b̄} are one orbit.
3. *Multiples of k.* At rest at return k, it retraces back to the start at 2k, rests again, and
   so on. So it is a zero of H_2k, H_3k, …. We keep the smallest k: after converging at k,
   check the returns j < k for a rest.
4. Many guesses near one orbit converge to it.

The old "mirror" class needs nothing extra. Such an orbit is collinear at τ and at rest at
the mirror image of its start at 2τ, so H finds it at even k with other end = mirror of start
(like H1).

**Checks before trusting an orbit.** |H| near the floor (~1e-12); |H| roughly squaring at
the end of Newton; the same answer at integrator tol 1e-12 and 1e-13. Then stability
(floquet prototype), as a separate step.

**Test first.** Before the whole island: the 3 × 3 block of starts around H1 and around H2
with k ≤ 12. Each should find its orbit, and the dedupe should merge the repeats.

## 8. Shotgun test near H1, H2 (2026-11-24)

`shotgun.ts --starts=near`: the 3 × 3 grid starts (spacing 0.001) around H1 and H2, k ≤ 12.
216 guesses in 11 s: 178 converged, 5 not converged, 33 stopped. 129 of the converged were at a
multiple of a smaller k. 10 distinct orbits:
- P (k = 1, 18 hits), H1 (k = 7, 11 hits), H2 (k = 8, 9 hits). Half periods 12.4526137140 and
  14.2315524825, against Hristov's 12.4526137138 and 14.2315524822.
- 7 more at k = 5, 6, 6, 9, 11, 11, 12. The k = 5 one rests at (−0.354, 0.289), outside the
  island. Not yet checked or tested for stability.

`animate.ts` → `output/periodic-newton/newton-paths.html`: Newton's paths from those 9 starts
(k = 7 near H1, k = 8 near H2). All 18 reach their orbit (within 1e-11). Near H1 some first
steps overshoot up to 0.018, along the nearly vertical curve ẋ′ = 0, before coming back.

## 10. Shotgun over the island and the whole triangle (2026-11-24)

Same code (§7), K = 12, integrator tol 1e-13 for H, 1e-12 for the k-th-return check.
`output/periodic-newton/shotgun-{island,domain}.{log,json}`, pictures `orbits-{island,domain}.png`
(both rest points of each orbit, mirrored to y ≥ 0, colored by k, over the decay map's survivors).

| | starts | guesses | time | converged | not conv. | stopped | multiples | distinct |
|---|---|---|---|---|---|---|---|---|
| island (survivors, 0.001) | 587 | 7044 | 6 min | 5032 | 395 | 1617 | 3525 | 137 |
| triangle (all, 0.01) | 3140 | 37680 | 10 min | 3065 | 3652 | 30963 | 318 | 1128 |

"Stopped" means the run escaped (most) or hit the time cap before k returns.

Island, by k: 6, 18, 28, 22, 14, 12, 18, 5, 3, 0, 7, 4 (k = 1 … 12).
- P, H1, H2 found, with 572, 156 and 64 hits. The k = 11 orbit from the old search,
  (0.0778, 0.0261), is **not** in the list. Expected: it was a mirror orbit, collinear at
  return 11, so at rest only at return 22 > K. Not checked by running K = 22.
- For k ≥ 5 many half periods are ≈ k × 1.7789 (P's half period): 10.6736 at k = 6, 12.4526 at
  k = 7, 14.2315 at k = 8, 19.568 at k = 11. These are orbits winding around P, several per k
  (Poincaré–Birkhoff predicts them in pairs).
- Several orbits have both ends at the same point (e.g. k = 5 (0.06665, 0.07029), k = 9
  (0.06766, 0.02596)): at rest at the start's own shape. By symmetry they must be collinear,
  crossing across the line halfway, i.e. mirror type.
- Newton sometimes wanders to starts far outside the triangle (e.g. (2.37, 0), (0.92, 3.69)).
  For masses 3:4:2 these are other shapes, not repeats, so they are kept.

Whole triangle, by k: 64, 317, 384, 181, 91, 37, 27, 12, 7, 2, 5, 1. In the picture many
orbits line up along curves. Are those families, or the same kind of orbit repeated toward a
collision? Not looked at.

**Not done:** the trust checks of §7 (tol 1e-12 vs 1e-13), stability, and a
look at the repeats the dedupe may have missed (tolerance 1e-7).

## 11. Island orbits, and a finer grid (2026-11-24)

"In the island": both rest points within 2 cells of a decay-map survivor (`island-orbits.ts`,
which merges runs). 15 of the 137 orbits from the island run qualify. Every one has
half period = (whole number) × P's half period, to 4 digits: orbits winding around P.

Completeness test: `shotgun.ts --starts=island-fine`, 4 new starts in each survivor cell
(±0.00025, so with the first run a 0.0005 grid; none on the axis). 26952 guesses, 24 min,
393 distinct orbits overall. In the island:
- **No new orbits.** All 15 are found again, typically with 4× the hits, as expected for 4×
  the starts.
- The one exception is the k = 12 collinear orbit, not found again. It was found from axis starts,
  and the fine grid has none.
So for k ≤ 12 the list looks complete, apart from orbits with basins smaller than ~0.0005.

Both island runs now save Newton's path for every guess (`path` in each outcome), for
animating. Not yet done: K > 12, trust checks, stability.

## 12. The failed guesses (red), 2026-11-24

`animate-island.ts` → `output/periodic-newton/island-paths.html`: all island starts at one k,
moving along their Newton paths, colored by the orbit they reach.

At k = 7, 18% of main-island starts fail, and 81% of the scattered survivor cells (decay-map
survivors not connected to the island: chaotic starts that happened to last 1000τ). There are
three ways to fail:
1. The start itself does not make k returns (escape, or the time cap). There is nothing to evaluate.
2. A Newton step lands on such a start.
3. Newton is stuck: 15 steps with |H| at 0.07–2 and steps ~1e-6. Example (0.10403, 0.00099):
   H changes by O(1) over 5e-7, not smoothly (0.10, −0.07, −0.29, 1.12 along y). That is real,
   not noise: tol 1e-11 … 1e-14 agree to 1e-7. So the finite-difference Jacobian (h = 1e-6)
   is meaningless there. Higher precision would not help. A smaller h (1e-9) could
   measure derivatives, but the linear model only holds within ~1e-8 there.

**"Give up when |H| stops decreasing" is not a safe search rule.** On the saved paths, "|H| not
halved in w steps" would cut 3417 / 1751 / 1033 converging guesses (w = 2, 3, 4). Newton often
wanders for several steps before locking on (e.g. 0.9 → 4 → 1 → 2 → 0.8 → … → 4e-14).
Display only: in the animation a failed path is cut at its smallest |H| and fades from there.

## 9. Equal masses: Li & Liao's 30 orbits (2026-11-24)

`general.ts`: `BrakeProblem(masses)`, H_k and Newton for any masses (same as h.ts / newton.ts,
which are wired to 3:4:2). Reproduces H1, H2.

`li-liao.ts`: their Table A1 (arXiv:1805.07980; `li-liao-equal.json`, 10 digits; r1 = (−½, 0),
r2 = (½, 0), r3 = (x, y), G = 1, T the full period). Convert T to our units (× λ^{3/2}). Take
the return of their start nearest T/2 as k, and run Newton from their start.
- **All 30 converge in 1 step**, moving 1e-11 to 7e-11 (their 10 digits). |H| ≤ 3e-12, and the
  half period agrees with T/2 to 8 digits (`output/periodic-newton/li-liao.log`).
- k ranges from 1 to 8.
- F12 = F13 and F23 = F24: each pair is one orbit seen from its two ends. F23's other end is
  F24's start with x → −x (A ↔ B). F12's other end has F13's triangle (same side ratios). So 28
  distinct orbits, as Hristov et al. (CeMDA 2024) say.

So every free-fall periodic orbit in their list is a zero of some H_k, as the reasoning says.
Their orbits are periodic in the full state; ours need only rest at the shape.

## 5. Zero curves near H1 (2026-11-24)

`curves.ts` → `output/periodic-newton/curves-k7.png`: a 150 × 150 grid of starts, ±0.002 around
H1, with k = 7. 41 s on 8 cores, no runs stopped. The curve ẋ′ = 0 is close to a straight line.
The curve ẏ′ = 0 is a U whose left arm passes through H1. They cross once, at H1, at a clear
angle (not tangent). There is no other k = 7 orbit in the window.

## 6. Newton (2026-11-24)

`newton.ts`: plain Newton on H_k, Jacobian by central differences (h = 1e-6), 2×2 solve, no
safeguards. Each step costs 5 integrations. Check (`check-newton.ts`), from starts moved by
(+off, −off):

| | off 1e-5 | off 1e-4 | off 1e-3 |
|---|---|---|---|
| H1 (k = 7) | 3 steps | 4 | 6 |
| H2 (k = 8) | 3 | 4 | 5 |

Every run converged to |H| ≤ 3e-13, within 1e-12 of Hristov's 100-digit start. Near the
end |H| roughly squares at each step (4e-4 → 2e-6 → 2e-9 → 1e-13), the sign that the
finite-difference Jacobian is accurate enough.

## 13. The island window with K = 22 (2026-11-24)

`shotgun.ts --starts=window --K=22`: every grid point of the island window (spacing 0.001, y > 0,
survivor or not), 6050 starts × 22 = 133100 guesses, 68 min (M1 Pro, 8 workers).
29099 converged, 11064 not converged, 92937 stopped; 11534 at a multiple; 1869 distinct.
`output/periodic-newton/shotgun-window-K22.{log,json}` (the file name now carries K when K ≠ 12).

All, by k (1 … 22): 36, 270, 460, 412, 241, 100, 53, 28, 20, 14, 20, 18, 18, 19, 20, 16, 15, 14, 25, 25, 23, 22.

In the island (`island-orbits.ts window-K22`, saved as `island-orbits-window-K22.txt`): **94 orbits**,
14 with k ≤ 12 and 80 with 13 ≤ k ≤ 22.
- **The old k = 11 mirror orbit is found at k = 22**, as §10 predicted: rest at (0.0778358286,
  ±0.0260857300), half period 39.1367958 = 22 × P's, 75 hits.
- Again almost every half period is k × P's to 4–5 digits. One exception: k = 5, (0.134010, 0.001011)
  → (0.023413, −0.006299), half period 3.9988 × P's, 1 hit.
- Several have half period k × P's minus ~1e-4 (e.g. 21.9999, 18.9997). Most have 1–2 hits.
- Some rest on the axis at both ends although no start was on the axis: k = 5 (0.052935 ↔ 0.094705),
  k = 13 (0.063984, 0.087318), k = 21 (0.073695 ↔ 0.080085).

Animation: `animate-island.ts window-K22` → `output/periodic-newton/island-paths-window-K22.html`
(8 MB). The script now takes the runs as arguments (default: island island-fine) and builds the
orbit list from them (`island.ts`, shared with `island-orbits.ts`). Colors are handed out per k, to
the orbits a guess at k can reach (at most 19); the other island orbits are faint rings.
A failed guess now also fades 2 steps after it stalls (from then on it stays within 5e-4 of
one point; stalled guesses still crawl ~1e-5 to 1e-4 per step, so a per-step test misses them).
Display only, like the cut at the smallest |H|.

Not done: compare with the island / island-fine runs (their output is on the other machine),
the trust checks, stability.

## 14. Integrating the orbits: how well they close, and the page (2026-11-25)

`check-periods.ts window-K22` → `output/periodic-newton/check-periods-window-K22.txt`: each of the
94 island orbits integrated from its start through m = 1 … 6 full periods (2k·m returns, tol 1e-13),
error = |(x′ − x, y′ − y, ẋ′, ẏ′)| at the 2k·m-th return.
- **One period closes**: ≤ 1e-10 for almost all, ≤ 1e-8 for every orbit except the k = 5 outlier of
  §13 (2e-7).
- After that the error grows by a fixed factor per period. About 20 orbits (P, H1, H2, …) stay at
  1e-11 for all 6 periods. The rest grow 10× … 1000× per period and come apart after 3–6 periods:
  unstable. A cheap first stability test, not yet compared with the floquet prototype.

The page, `index.html` + `page.ts` (`npm run slop` → `/prototypes/periodic-newton/?run=window-K22`;
data from `animate-island.ts`'s .json, served at `/periodic-newton/` by vite.config):
the animation, and a live orbit (LiveOrbit, regularized, tol 1e-13). Click a dot (where it is drawn
now) or a ring: the orbit that guess converged to runs from its rest point nearest the click.
"Repeat one period" restarts it every 2 × half period and reports how far it misses closing; off, it
keeps integrating. The data now has every orbit of the run (1869, `island` marked) and each guess's
orbit index; 35 converged guesses match no orbit within 1e-6 and stay gray, not clickable.

In the page, H1 misses closing by 1.5e-9 per period, against 6e-12 above. That is the stored half
period (good to ~1e-10, cf. 12.4526137140 vs Hristov's …138): the page compares the whole state at
t = 2 × half period, and near the rest the velocity changes like the acceleration × the time error.

With "repeat" off the page now also reports each period: at every 2k-th return (peak of I, the
island scene's section event) the distance from the start at rest, |(x′ − x, y′ − y, ẋ′, ẏ′)|, the
same number as check-periods.ts. So an unstable orbit can be watched coming apart period by period.

The page now has two modes (2026-11-25). **Orbits** (the default): every orbit of the run as its two
rest points, for one k or all; a slider with "all" at its left end (the default). All k: island
orbits colored by k (legend under the map); one k: a color per orbit. Orbits outside the island small
and faint. **Newton**: the animation as before, same slider (k ≥ 1; from "all" it goes back to the
last Newton k). Clicking launches the orbit in both modes.

**The orbits outside the island** (`check-periods.ts window-K22 --outside --M=2`, the 1775 not in
the island): all close after one period, 223 to ≤ 1e-10, 969 to 1e-10 … 1e-8, 583 to 1e-8 … 1e-6
(none worse). So they are periodic. But in the second period the error grows by a median factor
2e6 (quartiles 1e5 … 1e7; 10th percentile 8e3; one below 10), and 25 are lost in period 2. Against
the island's 10 … 1000 per period for the unstable ones: these are violently unstable, as expected
in the chaotic region. Not yet checked: whether the single one below 10 is a stable orbit away from
the island.

## 15. Stability by nudging: a cheap guess (2026-11-25)

`perturb.ts window-K22`: each island orbit's start and 8 starts nudged by ε = 1e-10 in 8 directions
of (x, y); the separation from the exact run in the section at the end of each period, median over
directions, for 8 periods (3.5 min). `output/periodic-newton/perturb-window-K22.{txt,json}`.

Pilot: P and H1 stay at ~ε for 8 periods. The unstable k = 7 island orbit (0.084530, 0.033318) grows
27–29× per period until ~1e-3, then levels off (no longer close); the same at ε = 1e-9.

**The mean growth from ε misreads stable orbits that drift first.** H2's separation goes 4e-9,
1e-8, 1e-8, 2e-8, then stays at 2e-8: bounded, but the mean says 1.9× per period. So also the late
growth: per period over the last 3 periods still below 1e-4.

Island orbits by late growth:
- **13 stable-looking (< 1.5)**: P, H1, H2, the k = 22 mirror orbit (0.077836, 0.026086), and
  k = 14 (0.076711, 0.015264), 15 (0.075939, 0.039304), 15 (0.077969, 0.030737), 16 (0.069323,
  0.010790), 19 (0.067499, 0.016176), 19 (0.081007, 0.008454), 21 (0.069232, 0.004204), 21
  (0.073695, 0), 21 (0.085355, 0.001483). Separations after 8 periods 1e-10 … 4e-8.
- **3 borderline (1.5–2)**: k = 21 (0.091211, 0.018070) bounces between 5e-9 and 9e-8; k = 16
  (0.083569, 0.004831) and k = 11 (0.069454, 0.017493) grow ~2× per period, steadily. Need more
  periods or the exact test.
- **78 unstable**: late growth from 2.8 up; median 100× per period; the worst are past 1e-4 after
  one period.

Not done: compare with the exact test (floquet prototype) on the stable-looking and borderline ones.

On the page (Orbits view), dot size = the nudge test: biggest for stable-looking (late growth
< 1.5), then shrinking with log(late growth) to the smallest at 1e4 per period or faster (26 of the
94 are past 1e-4 within a period or two). `animate-island.ts` reads `perturb-<run>[-outside].json`
when present and computes the late growth from the saved separations (`lateGrowth` in `island.ts`,
shared with `perturb.ts`). Orbits outside the island are not tested, so they keep the small faint dot.
The big dots sit inside the island; the small ones toward its edge.

**The orbits outside the island** (`perturb.ts window-K22 --outside --M=4`, 108 s on 8 cores;
`perturb.ts` now spreads orbits over worker threads and reproduces the island table exactly):
**none looks stable.** 1184 of 1775 are past 1e-4 within the first period (> 1e6 per period). The
other 591 grow 10 … 1e6 per period, median 8.5e4: 10 between 10 and 100, 114 between 100 and 1e4,
467 above. The least unstable (10–40 per period) rest near the island's edge, just outside the
2-cell rule: k = 8 (0.079592, 0.040222), 11 (0.089514, 0.015888), 9 (0.067659, 0.025957),
7 (0.074413, 0.043607), 6 (0.085780, 0.035774), 12 (0.092220, 0.022115); a few are far away
(k = 1 at (2.187481, 0), (−0.088579, 0.085110), …). On the page the gray dots use the same size rule
at about half the size.
Orbits outside the island are now colored by k too, on the same scale with the saturation and
contrast turned down. Seen this way: near the island (its edges, and two arms rising from its top)
they are high k; far from it, low k.

## 16. The exact test on the nudge-stable orbits (2026-12-06)

The floquet prototype's Lemaître monodromy (`monodromyLemaitre`, `traceTest(M, 4)`) on the 9
stable-looking orbits of §15 beyond P, H1, H2 and the k = 22 one, and on the 3 borderline ones; starts
and periods from `perturb-window-K22.json` (Desktop copy of output/). `refineBrakeOrbit` (with the
right energy) moves no start by more than 3e-11, so the stored orbits are already exact; the
monodromy's own closure is 1e-8 … 2e-7 over these long periods. Each run is 2–6 s. Verdicts are the
same at tol 1e-11, 1e-12, 1e-13 and 1e-14 (T moves by ≤ 1e-5).

| k | start (x, y) | nudge | T₁, T₂ (tol 1e-13) | exact |
|---|---|---|---|---|
| 15 | (0.075939, 0.039304) | stable | 0.7721, −0.5941 | **stable** |
| 19 | (0.067499, 0.016176) | stable | 0.8484, −1.7583 | **stable** |
| 19 | (0.081007, 0.008454) | stable | 1.99593, 1.2635 | **stable** (margin 4e-3) |
| 21 | (0.073695, 0) | stable | 1.99997, 0.1261 | **stable**, just (margin 3e-5, like k = 22) |
| 21 | (0.085355, 0.001483) | stable | 1.99997, −1.4421 | **stable**, just (margin 3e-5) |
| 21 | (0.091211, 0.018070) | borderline | 1.6831, −1.4820 | **stable** |
| 14 | (0.076711, 0.015264) | stable | 2.00022, 1.99999 | unstable, mildly (complex at tol 1e-12) |
| 15 | (0.077969, 0.030737) | stable | 2.1269, 2.00023 | unstable, mildly |
| 16 | (0.069323, 0.010790) | stable | 2.1414, 1.5132 | unstable, mildly |
| 21 | (0.069232, 0.004204) | stable | 2.00138, 1.99995 | unstable, mildly |
| 16 | (0.083569, 0.004831) | borderline | 2.3431, 2.1790 | unstable |
| 11 | (0.069454, 0.017493) | borderline | 2.4107, 1.8950 | unstable |

Checks: P gives 1.2154, −1.4642 and k = 22 gives 1.99997, −0.34187, as in floquet NOTES §4.

**So the island has 10 linearly stable periodic brake orbits we know of:** P, H1, H2, the k = 22
mirror orbit, and the 6 above. The nudge test's "stable" is right 5 times out of 9; its misses all
have a trace within 0.15 of 2 (growth ≲ 1.5 per period over 8 periods looks bounded). Several traces
sit within 5e-5 of 2, as Poincaré–Birkhoff chain orbits close to an elliptic centre should.
Script: `slop/prototypes/floquet/island.ts [tol …]` (reads the Desktop copy of perturb-window-K22.json;
`PERTURB=<file>` for another).
