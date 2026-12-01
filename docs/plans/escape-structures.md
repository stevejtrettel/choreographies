# Escape structures: design note and findings log

Started 2026-11-23 (Pacific). Status: **working note, for Steve's review**. It fixes only what the saved data
depends on. Everything else is listed as open on purpose. The build plan is §8.

Problem: planar three bodies, equal masses, starts at rest at energy −1, one start per point of the shape
sphere (Lambert equal-area disk, one 60° wedge). For each start: which body escapes for good, and when.
Goal: a trustworthy, zoomable picture of the structured sets.

**The invariant.** A definite answer is never wrong. "Uncertain" is always allowed, and is passed up to a
stronger method. We also do not want everything to come back uncertain: every threshold is judged on two
measured numbers, wrong definite answers (must be zero) and the fraction uncertain.

## 1. The plan in three lines

1. Every start: one double-precision run that also carries the **stretch** (§4).
2. Stretch too large for double: uncertain, rerun later at higher precision.
3. Independent checks: cheap ones from the start (mirror or relabelled copies of a start; neighbours where
   spacing × stretch is small); a differently formulated solver and sampled audits later.

## 2. What we have learned (2026-11-23)

Plain statements, each pointing to the finding in §6 that supports it. All of it rests on one segment of
2,049 starts unless stated; "double-double" always means the same code at 32 digits.

### 2.1 Stretch

**The idea.** Move a start a little; how much do the positions at a later time move? That ratio, relative
to the size of the triangle, is the *stretch*. One run gives it, by carrying derivatives with respect to
the start's two disk coordinates along with the orbit (§4, §6.6).

**It answers two different questions, which we had been mixing up.**
- *Is the double answer right?* Double's error is the stretch times about 2e-13, never more than 4e-12
  (§6.6). The escaping body from a double run matched the settled double-double answer in every one of 977
  cases with stretch below 1e11; the first wrong answer is at 2.4e11 (§6.6). Wrong answers only occur once
  the true error reaches 0.1 of the size (§6.5).
- *Is this pixel resolved?* Spacing × stretch is the predicted change between neighbours. Where it is
  below 0.1, neighbouring starts gave the same body in every pair; where it is above 100, they agree a
  third of the time, which is chance (§6.4, §6.9).

**Consequences.**
- For anything we can resolve, sampling is the limit, not precision. A pixel resolved at spacing h has
  stretch below about 0.1 / h; double is right to 1e11. With three decades of safety (limit 1e8), double is
  adequate down to a spacing near 1e-9. The earlier deep zooms (spacing 3.6e-6, §6.7) were far from it.
- There is no clean split between "structures" and "sea". The share of starts with stretch above G falls
  only as G^−0.03 (§6.4): each tenfold zoom resolves a few percent more. Most of any window stays
  unresolved; the picture is the resolved part, and the rest is marked as unresolved at that scale.
- Time is a poor measure of difficulty. At escape times 180–200 the stretch ranges from 1e4 to 1e22 (§6.4).
- A start's stretch says how much finer the grid must be there to resolve it. That is the natural guide for
  refinement.

**Direction.**
- Which two directions are carried does not matter; any two give the same information (§6.6).
- The directions that mean something come out of the calculation: the one of largest stretch runs *across*
  the local feature, the perpendicular one *along* it. They typically differ by a factor of 20,000 (§6.6).
  A strip is exactly that.
- Part of the stretch is one start being slightly ahead of its neighbour along the same orbit. Removing it
  (the *sideways* stretch) lowers the stretch by a typical factor of 3 and gives a sharper test of whether
  neighbours agree (§6.9). The prediction that this part would be small was wrong.

**Measuring one direction only was a mistake:** it produced apparent error outliers of 10,000× that vanish
with two (§6.5, §6.6).

### 2.2 Escape, by energy

**Level 0: the pair as a point.** Replace the bound pair by its total mass at its centre of mass. The third
body then has an exactly conserved energy

    E_out = ½ μ_out V² − m_k M / R         (equal masses: V²/3 − 2/R)

and escapes exactly when E_out > 0. This is a statement about energy, not about distance.

**Level 1: the pair's elongation.** Expanding the true pull in powers of r/R: the first correction cancels
(R is measured from the centre of mass), and the next is the quadrupole

    W = −m_k μ (3 (r·R̂)² − r²) / (2 R³)

of size at most U = m_k μ r_max² / R³, the *tidal unit*, where r_max = m_i m_j / |E_pair| is the largest
separation the pair can reach. For an equal-mass pair the following term vanishes too. W has a steady part,
its average ⟨W⟩ over the pair's orbit, which is handed back to the outer motion as the body leaves, and a
wobble at twice the pair's frequency, which averages away. So the estimate of the final energy is
E_out + ⟨W⟩.

**What the measurement showed (§6.10; 12,639 outgoing legs).**
- The point-mass energy predicts the final energy to within one tidal unit, as derived (largest error 0.64
  to 0.88).
- Adding W as it is at that instant does not help: that is the wobble.
- Adding the orbit average ⟨W⟩ does: the largest error is 0.042 units when r_max / R = 1/10, and it keeps
  shrinking in proportion as the body recedes.
- Every wrong call of escape against return, by any of the three estimates at any stage, had a margin below
  0.56 units.

**The test (§3.4).** Λ = (E_out + ⟨W⟩) / U. Escaped when the pair is bound, the body is moving outward,
r_max / R ≤ 1/10 and Λ > 5; returning when Λ < −5; otherwise uncertain, and the run continues.

**How big the uncertain gap is (§6.11).**
- in energy: about 0.003 either side of zero at 1/10 (1% of a typical escape's energy), 8 times narrower at
  each doubling of distance;
- in departure speed: slower than about 0.10 at that moment; 1% of escapes are slower than 0.116;
- in the picture: a band of median half-width 4e-10 disk units around a zero-energy line (99% of starts
  below 4e-5), against a 1024-grid pixel of 2.8e-3.

Uncertainty here costs integration time, not digits, and it is concentrated on the edges of escape regions.

**What was wrong with the earlier test.** It asked that the body be 10 times farther than the pair's
*current* separation. An eccentric pair caught at its closest passes that even when its far point is
comparable to R. It also had no margin.

### 2.3 Things that went wrong, and what they taught

- **A check that used someone else's ruler.** The first trust experiment scored everything against an
  earlier unregularized code that had not been examined for that role (§6.8). Rule since: before any
  existing piece gets a role, say what it is, what it is fit for, and how it has been checked.
- **A ladder is only a ladder if it converges.** The first double-double check stalled near 1e-19; the cause
  was mass ratios stored as doubles (§6.3). Three levels are needed to see a stall; two cannot.
- **Two runs one digit apart are one sample of the error, not a bound.** Levels far apart do not have this
  problem: if the finer run's error is a fraction ρ of the coarser one's, their difference is within a
  factor 1 ± ρ of the coarser run's true error.
- **"113 of 113" was 11 strips.** Neighbouring pairs are not independent; count features, not pairs (§6.4).

## 3. Fixed now

**3.1 How a start is identified (agreed 2026-11-23).** Scale the disk to radius 1. A start is a point
(a, b) / 2^L with whole numbers a, b, stored as (L, a, b) reduced so that a or b is odd; its disk coordinates
are (u, v) = √2 · (a, b) / 2^L.
- The name is the exact mathematical point. Each precision level computes its starting triangle from the
  integers at its own precision; double's rounding (about 1e-16) counts as part of double's error.
- Grids of different levels are nested. Reflection is (a, b) → (a, −b), so mirror copies are on the grid.
- Not run: the row b = 0 (isosceles, exact collision), the centre, the rim. The wedge's other edge (−60°)
  contains no grid point.
- Cell centres, anisotropic refinement and windows are all subsets, so this does not fix a sampling scheme.
- The earlier 1024 wedge grid is level 9 of this scheme. The earlier zoom windows (384 cell centres per
  side), the segment of §6.4 and the 400 random starts of §6.1 are not on it.

**3.2 The double stage (as measured so far; a candidate, not chosen against alternatives).**
- Code: `slop/trust/core.jl` (the integrator) and `slop/escape/kernel.jl` (one start → one record), number type Float64. A line-for-line port of the earlier JS design, verified as
  a port (§6.1). The design itself has not been compared with other integrators or formulations.
- Equations: Cartesian while the bodies are apart; Levi-Civita for a pair when its separation is under 0.1
  of its distance to the third body, until it exceeds 0.2.
- Integrator: DOP853 (order 8), relative and absolute tolerance 1e-13, eighth root by three square roots.
- Checks every 0.05 time units; stop at t = 1000.
- Start map: `slop/stretch/startmap.jl`, a port of the pre-existing JS map (`src/coords/shape.ts`,
  `src/ics/brake.ts`), identical to it in every bit on 2,049 starts. The map itself is checked only for
  energy −1, rest and centre of mass (to 4e-16).
- Escape test used in §6.1–§6.9: the earlier snapshot test (body beyond 5 initial sizes and 10 pair
  separations, receding, outer energy positive, pair energy negative). It has no margin and uses the pair's
  current separation, not its largest. **Replaced by §3.4 in the kernel (§8.1).**

**3.3 What a record holds (as written by the kernel, `slop/escape/kernel.jl`).** Raw quantities, so
thresholds are applied when reading.
- how the run ended: escaped (Λ passed 100), t limit, step failed, capped;
- the body; the end time; the start of the final outgoing leg; the number of outgoing legs that became
  hierarchical and turned back; steps; seconds;
- four snapshots, taken the first time Λ passed 1, 5, 10 and 100 on the final leg, and one more for the
  most advanced open leg if the run ended without an escape. Each: time, Λ, E* = E_out + ⟨W⟩, U, ε, R,
  stretch, sideways stretch, smallest stretch, direction of largest stretch, and the gradient of E* in
  (u, v). The stretch fields are empty in number types that do not carry derivatives.
To be added by the runner (§8.2): the start (L, a, b), the code version, the number type and tolerance.
Not recorded: E_out and ⟨W⟩ separately (only their sum); the pair energy (it is −m_i m_j / (ε R)).

**3.4 The escape test (proposed 2026-11-23, measured in §6.10).** For body k and the pair (i, j): **R** from
the pair's centre of mass to k, **r** the pair's separation, M = m_i + m_j, μ = m_i m_j / M,
μ_out = m_k M / (m_k + M).
- point-mass energy: E_out = ½ μ_out V² − m_k M / R (exactly conserved if the pair were a point);
- first correction (quadrupole; the dipole vanishes, and for an equal-mass pair so does the next term):
  W = −m_k μ (3 (r·R̂)² − r²) / (2 R³), and ⟨W⟩ its average over the pair's current Kepler ellipse;
- tidal unit: U = m_k μ r_max² / R³ with r_max = m_i m_j / |E_pair|, the pair's largest possible separation;
- hierarchy: ε = r_max / R;
- **margin: Λ = (E_out + ⟨W⟩) / U.**
Definite escape: pair bound, body moving outward, ε ≤ ε₀ and Λ > K. Definite return: the same with Λ < −K.
Otherwise uncertain: integrate further (U falls like 1/R³). Working values ε₀ = 1/10, K = 5.
In the kernel ε₀ = 1/10 is fixed; the run stops when Λ passes 100 and snapshots are kept at 1, 5, 10 and
100, so any K up to 100 is a reading-time choice. A definite return is not recorded as a verdict: the run
simply continues, and counts the leg if it turns back.
The time to plot is the start of the final outgoing leg (the last moment the body turned from incoming to
outgoing), which does not depend on ε₀ or K.

## 4. Stretch

**Definition (measured 2026-11-23, §6.6; proposed as the standard).** Let J be the derivative of the six
position coordinates at a fixed time with respect to the start's disk coordinates (u, v), a 6 × 2 matrix,
and `size` the largest side of the triangle at that time. The **stretch** is the largest singular value of
J / size. Also recorded: the smallest singular value and the direction in the (u, v) plane of the largest
stretch. J is carried along the run by a number type holding a value and two derivatives (`Dual{2}` in
`slop/trust/core.jl`), starting from the exact derivative of the start map (`slop/stretch/startmap.jl`).

**Sideways stretch (measured, §6.9; to be recorded alongside).** The same, after removing from each column
of J its component along the velocity, i.e. the position change that a pure shift in time along the orbit
would give. It is the better measure of whether neighbours see the same thing; the numerical-error
calibration (§6.6) is for the full stretch.

The first experiments (§6.4, §6.5) used one direction only (along the segment, largest component). §6.6
compares the two.

**What it is for.**
- spacing × stretch small: neighbouring starts see the same feature (resolved);
- stretch below a limit: the double answer is numerically converged (definite).

## 5. Left open on purpose

The stretch limit for "definite" (1e8 is the working figure); the cutoff for "resolved" (0.1 is where the
data was clean); the escape test's margin; where and how to refine; the higher-precision levels and their
own limits; the audit design; the independent solver; everything about rendering.

## 6. Findings log

Each entry: what was measured, on what, where the data is, and what it does not show.

**6.1 Julia against JS, double stage.** Same algorithm, 400 seeded wedge starts, identical initial states.
With an identical eighth root: identical verdicts, step counts, 37,418,178 evaluations and every bit of the
final state on 400 of 400. Julia 2.4–2.6× faster (one thread and 18 processes). With each language's own
power function: verdicts 400 of 400, timing and step counts 344 of 400. `output/langbench/`,
`slop/langbench/`. *Not shown:* the ratio for any other method; Julia threads.

**6.2 The generic core.** `slop/trust/check.jl`: Float64 results equal §6.1's on 400 of 400; the derivative
equals a central finite difference of double runs to 4e-8, 8e-7, 2e-5 at t = 5, 20, 40 (40 starts).

**6.3 Double-double.** The first convergence check failed: mass ratios (2/3, 1/3) were stored as doubles in
the Levi-Civita chart, capping accuracy near 1e-17. After the fix, on six starts to t = 80, each
thousandfold tightening of tolerance shrinks the gap by 2.9–3.3 decades, and the energy error at 1e-25 is
about 1e-24. `output/stretch/ladder_check.txt` (before), `ladder_check2.txt` (after). Coefficients are read
to 30 digits from `src/integrate/dop853-coefficients.ts`.

**6.4 Stretch and neighbours.** 2,049 starts on one segment (radius 0.3 at −10° to radius 1.25 at −50°,
spacing 5.07e-4), one double run each. `output/stretch/runs.txt`, `analysis.txt`, `strips.txt`.
- spacing × stretch < 0.1: neighbours had the same body in 113 of 113 pairs, which are **11 strips**;
- above 1,000: 32% the same, which is chance;
- the fraction of starts not (escaped with stretch below G) falls as a power of G with exponent 0.02–0.04
  for G from 1e2 to 1e9;
- stretch at a given escape time varies by many orders (escape times 180–200: 1e4 to 1e22).
*Not shown:* anything off this segment; the second direction; labels use the provisional escape test.

**6.5 Double against the double-double ladder.** The same 2,049 starts at Float64 1e-13 (with stretch),
Double64 1e-22 and 1e-25. `output/stretch/ladder-*.txt`, `ladder_analysis.txt`.
- the two double-double levels fired the same body on 1,338 of 1,338; "settled" (their gap under 1e-6
  throughout) on 1,227;
- double's answer against the settled one: stretch below 1e11, 953 right, 0 wrong; the smallest stretch with
  a wrong answer is 1.06e11;
- by true error: 944 of 944 right below 1e-2; every wrong answer had error 0.1 or more;
- error / stretch: median 3e-13, worst 3e-9;
- starts definite at a limit of 1e6, 1e8, 1e10, 1e11: 582, 767, 921, 953 of 2,049;
- cost: 5.1 CPU-seconds per start for all three levels (double cost: see §6.6);
- note: in this run the double run was stopped when the ladder stopped, so 541 starts whose double run
  fires later are not in these counts. §6.6 uses complete double runs.
*Not shown:* this is numerical convergence of one code. All levels share the equations, the code and the
provisional escape test. The worst-case error / stretch is unexplained. 564 starts where double-double ran
out and 147 with no escape by t = 1000 are unexamined.

**6.6 Stretch in two directions.** The same 2,049 starts, double, carrying ∂/∂u and ∂/∂v.
`output/stretch/runs2.txt`, `analysis2.txt`, `run2-log.txt`.
- body and detection time identical to the one-direction run on 2,049 of 2,049;
- cost per start, one thread, to first detection: plain double 10.1 ms, one direction 13.3 ms, two
  directions 16.5 ms;
- largest stretch / along-segment stretch: median 1.6, 95% 3.0, largest 330;
- the stretch is strongly one-directional: largest / smallest singular value has median 2e4 (starts with
  largest stretch under 1e11);
- double's error / largest stretch: median 2e-13, 95% 7e-13, worst 4e-12. The 10,000× outliers of §6.5 came
  from measuring one direction;
- double's answer against the settled double-double answer: largest stretch below 1e11, 977 right, 0 wrong;
  the smallest with a wrong answer is 2.4e11;
- definite at limits 1e6, 1e8, 1e10, 1e11 on the largest stretch: 560, 750, 921, 977 of 2,049.
*Not shown:* anything off this segment; the "settled" answers are §6.5's (same code, provisional escape test).

**6.7 Earlier deep zooms (examined as evidence, not relied on).** `slop/escape-strips.ts` (JS, so double
only): two runs at 1e-13 and 1e-14, "diverged" when they differ by 1e-3. A window is name:column:row:side:n,
an n × n grid of cell centres over a square of the 1024 map; all seven used n = 384, sides 64 to 0.5 pixels
(spacing down to 3.6e-6). One JSON line per start with every syzygy; 0.4–1 GB per window. In the first
20,000 records of the deepest window: 75% diverged, 16% escapes, 9% no escape by t = 1000.

**6.8 Withdrawn.** The first trust experiment (`output/trust1/`, `slop/trust/exp1*.jl`, `diag.jl`,
`tolscan.jl`) scored everything against the earlier unregularized Taylor code in `slop/julia/bench.jl`
(double-double, order 34 and 30), which had not been examined for that role. Its figures are not to be
used. One qualitative lesson from it is worth re-testing properly: the difference of two runs one digit
apart in tolerance is a single sample of the error, not a bound.

**6.9 Sideways stretch.** The same 2,049 starts. `output/stretch/sideways.txt`, `sideways_analysis.txt`.
- stretch / sideways stretch at detection: median 3.2, 90% 11, largest 180 (1,787 starts); no growth with
  escape time (median 5.0 for escape times under 40, 2.8 above 200). My expectation that the along-orbit
  part would be small was wrong: it is a steady factor of a few;
- neighbours with spacing × stretch < 0.1, as defined: 92 pairs, all the same body; with the sideways
  stretch: 153 pairs, all the same body;
- the sideways stretch gives the sharper transition: same body in 96% of pairs at 0.1–0.3, 69% at 0.3–1,
  47% at 1–3 (as defined: 100%, 94%, 79%).
*Not shown:* small samples (16 to 48 pairs per bin between 0.1 and 100); one segment; pairs come in strips.

**6.10 Escape by energy.** The 2,049 segment starts, plain double, to t = 3000, no escape test; every
outgoing leg of every body followed until it turns back or reaches ε ≤ 1/200 with E_out > 0 (taken as
final). `slop/escape/energy.jl`, `output/escape/legs.txt`, `energy_analysis.txt`. 12,639 legs: 1,954
escaped, 10,621 returned, 64 open at t = 3000.
- error of each prediction of the final outer energy, in tidal units U (escaped legs; largest over 1,954):

  | ε ≤ | point mass E_out | E_out + W now | E_out + ⟨W⟩ |
  |---|---|---|---|
  | 1/2 | 0.88 | 0.50 | 0.26 |
  | 1/5 | 0.68 | 0.58 | 0.095 |
  | 1/10 | 0.64 | 0.61 | 0.042 |
  | 1/20 | 0.64 | 0.61 | 0.023 |

  The point-mass energy is good to under one tidal unit, as derived. The instantaneous correction does not
  help (it is the wobble); the orbit-averaged one does, by a factor of 15 at ε = 1/10;
- sign test on all finished legs: every wrong sign, for any predictor at any ε, had |prediction| < 0.56 U.
  With E_out + ⟨W⟩ at ε ≤ 1/10: 0 wrong of 3,441;
- cost of a margin, with E_out + ⟨W⟩ at ε ≤ 1/10: K = 5 leaves 9 of 3,441 legs undecided at that moment,
  K = 10 leaves 22;
- the orbit averages used for ⟨W⟩ agree with quadrature to 12 digits.
*Not shown:* the "truth" is the same double run later, so this tests the physics of the approximation, not
the numerics; one segment; equal masses, planar; the 64 open legs.

**6.11 Size of the uncertain gap in the escape test.** From `output/escape/legs.txt` and
`output/stretch/runs2.txt`. Band = 5 tidal units either side of zero.
- half-width in energy: median 3.2e-3 at r_max / R = 1/10 (1.1% of that leg's final energy; 90% of legs under
  6.5%), 4.0e-4 at 1/20; final energies of the 1,954 escapes: median 0.29, 1% below 0.0045;
- as a departure speed: about 0.10 at 1/10, 0.035 at 1/20; speed at infinity: median 0.94, 1% below 0.116;
- in the picture, half-width = 5U / |gradient of E_out in the disk|, over 977 starts with stretch below
  1e11: median 4.4e-10, 90% 5.5e-7, 99% 3.6e-5 disk units; 2 of the 977 inside the band.
*Not shown:* first-order estimates, taken at the moment the earlier snapshot test fired; the time cost of
integrating slow departures further.

**6.12 The syzygy census's refinement (read in full as evidence, 2026-11-23; not reused).**
`slop/refine-census.ts`, `refine-store.ts`, `census-core.ts` (691 lines, JS, double). Its run data is not on
this machine. What it does: a nested square lattice (integer coordinates on the finest level); a cell is
refined (5 midpoints, 4 quarters) when its corners' words differ; cells are ranked by the earliest differing
letter, coarser first; cells with an untrusted corner go last; at the coarsest levels a marked cell's 8
neighbours are marked too; work goes in rounds of about 50,000 starts.
Better designed than our plan as it stands:
- *running*: a pool of workers pulling jobs from a queue; each round's plan written whole before it starts;
  job files renamed only when complete; an exact restart from the saved files; a crashed job retried once;
  a step cap and a wall-clock cap per start; a time budget with a clean stop; a progress line every 30 s; a
  status command; the configuration and any changes saved with the run;
- *any-time order*: most important and coarsest first, so a stopped run is a complete coarser picture;
- *trust at the decision*: its "gap" rule judges the quantity whose sign decides a letter, with that
  quantity's own error, each run taken at its own event, a floor against chance agreement, and a rule for
  events that may or may not happen. Its two runs are three decades apart in tolerance (1e-10, 1e-13);
- *validation built in*: a fixed 1% of starts, chosen by a hash of their coordinates, get a third run, and
  contradictions are reported per level.
Worse than our plan: the refine decision knows only that corners differ, not how much finer the grid must
be (a code comment records refinement along collision curves being "slow and mostly gray"); lattice
coordinates are relative to each run's window, so starts are not named across runs; at most 8 levels; the
snapshot escape test.

## 7. Open items (not yet in the build plan's tested pieces)

- Everything measured so far is on one segment. Whether the numbers hold across the wedge is piece M.
- The higher-precision stage: its own stretch limit, and carrying stretch at that precision (the stretch
  type is built on doubles).
- Sampled audits against a differently formulated solver. All levels so far share one set of equations.
- Rendering.
- The 64 legs still open at t = 3000 (§6.10) and the starts with no escape by t = 1000.

## 8. Build plan (2026-11-23; audited the same day, see §8.5)

Four pieces, in order. **Status: K is built; R, S and M are proposals awaiting Steve's review.** Nothing
after K is to be built before that review.

### 8.1 K. The kernel: one start → one record. Built: `slop/escape/kernel.jl`.

Input: a start state, a number type, a tolerance. It runs the orbit (carrying the stretch when the type
allows), follows every outgoing leg, applies the energy test of §3.4 and returns the record of §3.3. The
same code runs in double with stretch and in double-double without.

| test | pass condition | result (segment, 2,049 starts; `output/escape/kernel_tests.txt`) |
|---|---|---|
| K1 same values with and without stretch | identical on every start | **passed**: outcome, body, times, step count identical on 2,049 of 2,049 |
| K2 escape test against the far-out truth of §6.10 | same body wherever both decide; no escape called that the far-out run lacks | **passed**: 1,794 of 1,794 same body and same start of the final leg; 0 extra escapes. (The far-out run, to t = 3000, has 160 more; 159 begin after t = 1000.) |
| K3 cost | reported | 12.1 ms per start plain, 18.4 ms with stretch (one thread). Decides earlier than the snapshot test on 1,786 of 1,788, by a median 11.5 time units; same body on 1,788 of 1,788. None of the 255 starts without an escape by t = 1000 was inside the uncertain band. |
| K4 double against double-double with the kernel | a stretch limit below which double never differs from the settled double-double answer | **running** |
| K5 exact tests that need no ladder | to be designed: a two-body orbit through a regularized collision against its closed form; a start and its relabelled or rotated copy giving the matching answer | **not started** (this item was dropped from an earlier list and is restored here) |

### 8.2 R. The runner: a list of starts → files of records. Proposal.

Language: Julia. The design is taken from the syzygy census (§6.12), rewritten.

- **Input.** A run directory with `config.json`: number type, tolerance, t limit, caps, the code version
  (git commit and a hash of the kernel and core files), and the list of starts as one or more blocks
  (level L, ranges of a and b) or an explicit file of (L, a, b).
- **Plan.** `plan.json`, written to a temporary name and renamed: the starts cut into jobs of about 500,
  in an order that mixes regions (so slow and fast starts are spread across jobs).
- **Workers.** Separate Julia processes. Each claims the next unclaimed job by creating `job-N.claim`,
  writes records to `job-N.txt.part`, and renames it to `job-N.txt` when the job is complete. A claim older
  than a time limit with no finished file is taken over by another worker, which continues after the last
  whole line of the `.part` file.
- **Record line.** `L a b` then the kernel's record (§3.3).
- **Caps.** A step cap and a wall-clock cap per start (in the kernel already); a capped start is recorded
  as such, never retried silently.
- **Mirror check.** Starts whose hash of (L, a, b) falls in a fixed 2% are also run as (L, a, −b); the
  runner's status reports pairs that disagree where both are definite.
- **Commands.** `init` (write config and plan), `work` (one worker), `run N` (start N workers and wait),
  `status` (jobs done, starts per second, outcomes, mirror disagreements), `collect` (one sorted file).

| test | pass condition |
|---|---|
| R1 kill and restart | kill all workers mid-run, run again; the collected file is identical to an uninterrupted run's |
| R2 mirror copies | every pair with both definite gives the mirrored body and equal times |
| R3 throughput | starts per second on 18 workers, against 18 × the one-thread rate |
| R4 no lost or doubled starts | the collected file has exactly the planned starts, each once |

### 8.3 S. The subdivision rule, chosen by replay. Proposal.

- **S1, one dimension, no new runs.** The segment's 2,049 points contain nested grids of 129, 257, 513 and
  1,025. Start from 129; a rule picks intervals to halve; new points are looked up in the kernel's records.
  Rules compared: (a) ends give different bodies; (b) spacing × sideways stretch between 0.1 and X, for
  X = 1, 3, 10, 100; (c) either. Scores: points computed against 2,049; resolved intervals found against
  those present at the finest level; intervals called resolved whose interior points disagree (must be 0).
  Also tabulated: for an interval with a given spacing × stretch, the share of its children that are
  resolved after 1, 2, 3, 4 halvings.
- **S2, two dimensions.** One fully computed patch on the lattice (256 × 256 at a level to be chosen in a
  region with strips; about 65,000 starts). The same replay on square cells, then with cells split only
  across the direction of largest stretch.
- **Also from the same data:** how many boundaries between resolved strips are zero-energy lines, whose
  position can be estimated from E* and its gradient without subdividing.

Pass condition for adopting a rule: zero wrong inferences in S1 and S2, and fewer points than computing
everything for the same resolved structure.

### 8.4 M. A first map. Proposal.

The whole wedge at lattice level 9 (the spacing of the earlier 1024 grid, about 137,000 starts) through the
runner, mirror check on. Purpose: to see whether the segment's numbers hold everywhere, namely the share of
starts under each stretch limit, the stretch needed for neighbours to agree, the share inside the uncertain
band, and cost per start. Estimated cost at the segment's mean of 18.4 ms per start: about 2,500 CPU-seconds
(derived: 137,000 × 0.0184), a few minutes on 18 workers. The segment's mix of starts may not match the
wedge's, so this is an estimate, not a measurement.

Deferred until M's data is in: the higher-precision stage; audits; rendering.

### 8.5 Audit of this note (2026-11-23)

Read top to bottom after K was built. Found and fixed: two cross-references broken by renumbering; the
record definition (§3.3), which still described the earlier detection-time record; two places where §3.4
did not match the kernel; a dropped item (exact tests, now K5); an obsolete to-do list (replaced by §7);
findings out of order. Not fixed, by design: §2 and §6.4–6.9 report results obtained with the earlier
snapshot escape test; K2 and K3 show the kernel names the same body on every start where both fired, and
K4 redoes the double-precision limit with the kernel.
