# Escape map of the equal-mass fundamental domain at 1024: plan

Status (2026-11-23): **run paused**, 88.8% of the 1024 wedge trusted. §8 has the run log, the current state
and how to resume. (Planned 2026-11-18; launched 2026-11-20.)

Replaces the all-ratio overnight run of `escape-maps.md` (stopped 2026-11-18,
its data kept in `output/escape-maps/`). Builds on the design in
`escape-census.md` and the measurements below.

## 1. Goal

One picture, done well: the free-fall (brake) starts of **equal masses**, over
one fundamental domain of the six-fold symmetry, at **1024 resolution**, each
pixel coloured by the body that escapes for good, where every coloured pixel is
trusted, and black where we cannot decide. Also, from the same data: the time
the escape began, and the final binary's elements.

Not in scope now: other mass ratios (their data stays; they can follow with the
same pipeline), 1:10:100 regularization.

## 2. Decisions for Steve

| | question | options | suggestion |
|---|---|---|---|
| D1 | domain | **A** 60° wedge of the equal-area disk (θ from −60° to 0°: Lagrange point, collision point at −60° on the rim, Euler point at 0°); **B** the Agekyan–Anosova triangle in its usual (x, y) | A: equal-area pixels, matches the disk maps, 34,316 points already computed fit exactly. B if direct comparison with the syzygy census and the literature matters more |
| D2 | resolution | 1024 | agreed |
| D3 | when an escape counts as final | (i) as now: snapshot test, then run on until the body is 20 L0 away; (ii) snapshot test only; (iii) the proof-based certificate of `escape-census.md` §2 (never built) | decide from the benchmark numbers (§6): how early each fires, and whether any detected escape ever came back |
| D4 | order of the expensive stage | coarse to fine over the wedge (a complete 256, then 512, then 1024 picture at any moment); or region by region | coarse to fine |
| D5 | the integrator for the expensive stage | from the benchmark (§6) | — |
| D6 | check-ins and pictures | which maps, how often (Pacific time) | — |

## 3. What the last run taught us (measured on its data)

- **The cheap stage works.** Double precision, two runs (switching Levi-Civita
  at 1e-13 and 1e-14), about 200 starts per second on the machine. It decides
  39% of equal-mass starts. Every one of 520 spot checks agreed with
  double-double.
- **The expensive stage (double-double, Feagin14 at 1e-28 and 1e-25) rescues
  about 60% of what the cheap stage leaves**, at about 27 starts per minute on
  18 threads. Its trusted verdicts were never checked by an independent,
  more precise method. They must be (§5).
- **Where its time went** (38,000 runs, 371 CPU-hours): trusted escapes 37%,
  diverged 42%, capped at 120 s 13%, no escape by t = 2000 7%.
- **Waste: runs continued after the two runs diverged**, although the verdict
  could no longer change: about 23% of all its time. Fixed by the exit rules of §4.
- **The settling phase** (after detection, until the body is 20 L0 away) took a
  median 61 time units, about a quarter of a trusted run. In 24,164 trusted
  runs, no detected escape ever came back.
- **Cost per unit of time is flat** (51–64 ms) whatever the closest approach,
  so close encounters do not drive the cost. Likely overhead: stopping every
  0.25 time units, and a general solver in double-double. To be profiled.
- **Refinement cannot skip pixels** at this scale (replay in
  `escape-maps.md` §8): compute every point.
- **For equal masses the mirror v → −v is exact** on the grid (39,885 of 39,885
  pairs).

## 4. Design

**Grid.** Points u_k = √2 (k/512 − 1), k = 1 … 1023, and the same for v. This
contains every point of the old 512 grid (odd k), so its results carry over.
The row v = 0 (k = 512) lies on a mirror line, where starts are exactly
symmetric and run into exact collisions: dropped. The other boundary of the
wedge (θ = −60°) meets no grid point exactly. Wedge points: 136,991, of which
34,316 are old 512 points and 102,675 new.

**Cheap stage** (as before, JS double): all 102,675 new points. About 10
minutes.

**Expensive stage**: every point the cheap stage leaves undecided. Expected
about 84,000, minus 4,398 done already in the old run: **about 79,000 runs**.
At the old method's rate that is about 49 hours. The benchmark decides the
method and gives the real number.

**Every run stops the moment its verdict is fixed:**

| situation | verdict | stop |
|---|---|---|
| both runs pass the escape rule (D3) for the same body, before they diverge | trusted escape | at once |
| the runs diverge with no escape candidate open | undecided (diverged) | at once |
| the runs diverge while an escape candidate is open | wait: escape if it settles, undecided if it comes back | when it settles or comes back |
| either run fails | undecided (failed) | at once |
| wall-clock cap reached | undecided (capped) | at once |
| t = TMAX, no escape, no divergence | undecided (no escape yet) | at once |

Each of these is checked in the code and in the pilot (§7), not assumed.

**Each record saves**: point, verdict and reason, the escaping body, time of
detection, time the escape began (end of the last close three-body
interplay), divergence time, final binary (a, e) and v∞, closest approach,
seconds, steps and function evaluations per run, and the method version. All
results go to `output/escape-wedge/`; nothing is filtered away.

## 5. Validation

- **V1, cheap vs expensive:** 1% of cheap-trusted points rerun in the expensive
  stage. Expected contradictions: 0.
- **V2, expensive vs an independent, more precise method** (new): a sample of
  expensive-trusted points rerun at 64 digits (Taylor). Expected
  contradictions: 0. The benchmark gives the first sample; 1% during the run.
- **V3, rotation symmetry** (new): we no longer compute outside the wedge, so
  about 300 starts at the exact 120°-rotated positions of wedge points (not
  grid points) are run through both stages. Their escaping body must be the
  rotated label.

## 6a. The integrators (built 2026-11-20, `slop/julia/bench.jl`)

Measured on the old run, before choosing them:
- cost per time unit was flat (51–64 ms) in closest approach: overhead, not
  physics (Feagin14 at 1e-28 takes ~300 steps × 35 force evaluations per time
  unit, in a general solver library);
- deep encounters cost digits: trusted 81% when the closest approach was above
  1e-3, 22% below 1e-8; the runs diverged ~65 time units earlier. Cartesian
  coordinates lose log₁₀(1/r) digits when a separation r is the difference of
  two positions of size 1.

| | method | why |
|---|---|---|
| I1 | Feagin14, Double64, Cartesian (the old method), with the exit rules of §4 | baseline |
| I2 | Taylor series, Cartesian; Double64 (tol 1e-28/1e-25) and Float64x4 (1e-60/1e-57) | long steps, cheap per step at high precision |
| I3 | Taylor series on the triangle sides r12, r23, r31 (Lagrange's form), same precisions | a close pair's separation is a state variable, never a difference |
| I4 | Taylor with switching Levi-Civita | only if I3 does not recover the digits |

Taylor details: coefficients by recurrences (w = |r|², s = w^(−3/2), G = r s),
order ⌈−ln(tol)/2⌉ + 1 (34 at 1e-28, 30 at 1e-25, 71 at 1e-60, 67 at 1e-57), step from the last two
coefficients (Jorba–Zou) with a relative tolerance per block (I3: each side and
each side velocity), series in a rescaled time τ = (t − t₀)/σ with σ the last
step, so high-order coefficients do not overflow (Float64x4 turns overflow into
NaN). Positions at the check times are exact series evaluations.

**Checks (5 points, t = 0 → 10):** the two 64-digit integrators agree to
~1e-56. Against them, the double-double errors are: Feagin14 up to 4e-21
(energy drift up to 2e-22 on a close-encounter point), I2 similar or better,
I3 smallest (energy drift ~1e-27 on every point). Speed per time unit, one run:
Feagin14 ~18 ms, Taylor double-double ~4 ms, Taylor 64-digit ~70 ms.

## 6. Stage 0: the benchmark (before anything else)

A fixed sample of 200 points of the finished 64 × 64 window, inside the wedge,
chosen with a fixed seed: 100 trusted by double-double, 60 diverged, 20
capped, 20 with no escape by t = 2000. Run on the whole machine (no other run
going), each through:

- **(a)** the old method with the exit rules of §4;
- **(c)** a Taylor integrator in double-double, same trust rule;
- **(d)** a Taylor integrator at 64 digits (cap 600 s);
- **(b)** switching Levi-Civita in double-double: only if (a), (c), (d) show
  black pixels diverge at close encounters.

Also: a profile of (a), to find where its time per time unit goes.

**Reported:** seconds per point (median, mean, by outcome); agreement on every
trusted verdict (must be complete); how many of the 100 black points each
method rescues; for D3, when each escape rule fires.

## 7. Steps and gates

1. **Stage 0, benchmark** (§6). Building about 2 hours, running about 1 hour.
   **Gate:** Steve reviews the numbers; D3 and D5 decided.
2. **Cheap stage** for the 102,675 new points. About 10 minutes.
3. **Pilot:** 1,000 random undecided wedge points with the chosen method.
   Profile time by outcome; check every exit rule fired as designed; V1–V3
   on the pilot. **Gate:** Steve reviews before the long run.
4. **The long run**, in the order of D4, with check-ins as in D6.
5. **Black pixels:** a 64-digit pass if the benchmark shows it rescues enough
   per hour. Decided with Steve then.

Before each step: replay or measure, report briefly, then decide
(`escape-maps.md` §8).

## 6b. Benchmark results (2026-11-20; `output/escape-bench/`, `node slop/bench-report.cjs`)

- All trusted verdicts of all five methods and the old run agree. No detected escape came back.
- Seconds per start (median): Feagin14 dd with exit rules 14.3; Taylor dd 3.4–3.8; Taylor 64-digit 66–68.
- Black starts rescued (of ~100): Feagin14 dd 0, Taylor dd 1–3, Taylor 64-digit 55.
- Runs diverge (median t): every dd method ~276; 64-digit ~808. Sides vs Cartesian: no real difference.
- Double-double first, 64 digits only on what it leaves: 4.8 s vs 62 s on starts dd decides, same cost on the rest.
- 64-digit leftovers (46): 3 diverged, 43 hit time limits (cap 300 s or t = 2000) with the runs still agreeing.
- **Long test** on those 43 (64-digit sides, t ≤ 10,000, cap 20 min): 24 trusted escapes (detected t = 1,031–8,608),
  15 capped and 2 at t = 10,000 still agreeing, 2 diverged. Decided by 10 / 15 / 20 min of a fresh run: 12 / 20 / 24.
  616 CPU-minutes, ~26 CPU-minutes per rescued start. Cost per time unit 100–550 ms (tight pairs). Only one of the 24
  had an earlier trusted verdict (agrees); the rest need an independent check.

## 8. Run log and current state (2026-11-23)

Code: `slop/julia/escape-wedge.jl --run` (phases A, B, C as in its header). Data: `output/escape-wedge/`
(`run.jsonl` one record per node per stage, `run.log` progress, `chain.log` decisions and restarts,
`state/*.jls` saved states of capped runs, `fill.txt` the phase-B methods, `paused.txt` when paused).
No contradiction in any validation rerun.

| when (Pacific) | what |
|---|---|
| Nov 20, 17:19 | launched on 18 threads |
| Nov 21, 00:21 | restarted with phase C added (stalled double-double nodes rerun long instead of sent to phase B) |
| Nov 21, 06:00 | phase A (double-double) done |
| Nov 22, 21:58 | phase B (48 digits, I3td, cap 300 s) done on 38,985 nodes: 24,557 trusted, 12,833 diverged, 1,595 capped still agreeing |
| Nov 22, 21:58 – Nov 23, 00:41 | phase C (double-double, cap 300 s) on 1,655 stalled nodes: 600 done, about 15% decided; paused (low yield) |
| Nov 23, 00:53 | phase B again with `fill.txt` = "I3td I3qd": 64 digits on the 48-digit divergers (12,875 nodes). 48-digit runs that were capped while still agreeing are skipped: they need time, not digits |
| Nov 23, 02:07 | cap raised to 600 s (`WEDGE_QD_CAP=600`): decided 64-digit runs piled up near 300 s (median 225 s, 90% < 279 s) |
| Nov 23, 09:57 | paused at 1,200 of 12,569 nodes to free the machine for the escape strips (`escape-strips.md`) |

**64-digit yield at the 600 s cap** (1,007 runs): 52% decided, 22% capped still agreeing, 26% diverged; about
84 decided per hour on 18 threads (mean 388 s per run). Projection for the rest: about 70 hours, about +4.8% of the
wedge (to roughly 93% trusted).

**Maps now:** 1024 88.8% trusted, 512 88.7% (`node --experimental-strip-types slop/escape-wedge-map.ts` →
`maps/status-*.png`).

**Resume** (phase B continues where it stopped, then the rest of phase C, 1,497 nodes):
1. `rm output/escape-wedge/paused.txt`
2. check `output/escape-wedge/fill.txt` is "I3td I3qd". Write it from bash (`printf 'I3td I3qd
' > …`); a
   PowerShell `Set-Content` with positional arguments once wrote to a file named `I3td I3qd` instead.
3. from the repository root, with `WEDGE_QD_CAP=600` in the environment:
   `julia -t 18 --project=slop/julia slop/julia/escape-wedge.jl --run`
   (pause again by creating `paused.txt`: running starts finish, then the process exits).

**Not done yet:**
- **No phase continues from the saved states.** Capped runs (`state/*.jls`) restart from t = 0 if rerun,
  and phase B counts nodes whose last method was capped as settled. An extension pass that continues
  from the saved states is the natural next step for those nodes.
- **The 600 s cap applies to both fill methods**, 48 and 64 digits.

**Pictures from this data:**
- `slop/escape-wedge-timemap.ts`: maps coloured by body and faded by escape time.
- `slop/escape-wedge-3d.ts` with `slop/escape-wedge-3d.html`: a single-file 3D relief.
- `slop/escape-relief/` (`index.html`, `main.js`) with `slop/escape-relief-build.ts` → `output/escape-relief-site/`:
  the standalone relief site, uploaded as is and served over http(s); three.js comes via an import map.

