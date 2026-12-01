# Escape maps for several mass ratios: plan for reliable data and an overnight run

Status: **decided and building** (2026-11-17). Steve's decisions (§7):
- **masses (1,1,1), (1,2,4), (1,5,25), (1,10,100)**: wide spreads, ratios
  1:r:r². (1, 1/10, 1/100) is the same problem as (1, 10, 100): only mass
  ratios matter, and labels permute.
- **Partial data is fine.** So everything is progressive: nested grids,
  coarse to fine (N = 64, 128, 256, 512), every ratio at each level before
  the next level; double-double works through the grey starts in the same
  order, alongside, as they appear. Stopping at any moment leaves usable
  maps.
- **Check-ins from the phone:** a status script summarizes progress and
  redraws the maps from whatever is saved, so Claude can send them.

Sections below were written before these decisions; where they differ
(§3 masses, §5 allocation), the above wins.
Builds on `escape-census.md` (the design) and on today's measurements
(§1). Machine: i7-12700KF, 12 cores / 20 threads, 16 GB, Windows.

Goal: for each of a few mass ratios, a map of free-fall (brake) starts colored
by the mass that escapes for good, where every colored pixel is trusted, and
grey pixels say why they are not. Data good enough to show Richard, and to
zoom into later.

---

## 1. What we know from today

All at energy −1, equal masses.

| measurement | result |
|---|---|
| snapshot escape test (census-core's `escapedBody`) | 0 of 1,435 detections came back |
| JS double: escape decided before the two runs diverge | 41% of 500 random starts |
| those, checked in double-double (Julia) | 10 / 10 confirmed |
| JS double after divergence | body agrees across runs 30% of the time: chance |
| double-double (Feagin14 1e-28 vs 1e-25) on grey starts | 18 / 40 settled, so about 68% of the map would be trusted |
| double-double cost | median ~18 s per grey start, max ~190 s (one start, all runs) |
| double-double through close encounters, no regularization | 0 failures in 170 starts, passes as close as 5e-11 |
| JS P (LC 1e-13) vs P14 (LC 1e-14) as the double pair | flags divergence as well as LC vs Lemaître, at 1/30 the cost |
| JS cost, early stop (escape agreed or runs diverged) | about 0.004 s of wall time per start on 18 workers |

## 2. The domain: the upper hemisphere of the shape sphere

For equal masses, the triangle D (x ≥ 0, y ≥ 0, (x + ½)² + y² ≤ 1) is a
fundamental domain of the six label permutations. For unequal masses only
the reflection is left (it maps a triangle to its mirror image and keeps the
escaping body), so the domain is a whole **hemisphere of the shape sphere**,
s₃ > 0, about 6× the area of D.

We already have the pieces: `ThreeBodyShape` (`src/coords/shape.ts`, any
masses) and `brakeState` (`src/ics/brake.ts`), which turns a shape s and an
energy into the brake start.

**Pixels.** Lambert's azimuthal equal-area projection, centred at the
Lagrange point L₊ = (0, 0, 1), maps the hemisphere to the disk of radius √2:

```
(u, v), ρ = |(u, v)| ≤ √2:   s₃ = 1 − ρ²/2,   (s₁, s₂) = (u, v) · √(1 − ρ²/4)
```

An N × N grid on [−√2, √2]² then gives pixels of equal area on the shape
sphere, so pixel counts are areas. The rim ρ = √2 is the equator (collinear
shapes, which fall straight into collision). The collision points, Euler
points and L₊ are drawn on the map (`specialPoints()`).

N = 512 gives about 206k starts per mass ratio. That is about as fine as the
syzygy census's 0.0025 grid on D (49k starts on 1/6 of the hemisphere ≈ 295k
on the whole).

**A built-in correctness test.** For equal masses the full disk must have
the six-fold symmetry: a 120° rotation about L₊ is a cyclic relabelling
(the escaping mass relabelled with it), and the reflections through the
collision/Euler meridians are transpositions. Any break in that symmetry
on trusted pixels is a bug. We also check that the part of the disk over D
agrees with the (x, y) grid we already have.

## 3. Mass ratios (to decide, §7)

Suggestion, five maps:

| masses | why |
|---|---|
| (1, 1, 1) | the reference; symmetry test; ties to the syzygy census |
| (1, 1, 0.5) | isosceles, lighter third body |
| (1, 1, 2) | isosceles, heavier third body |
| (1, 0.8, 0.8) | Li & Liao's Table A2 masses |
| (3, 4, 5) | fully unequal; contains the Pythagorean problem, a known escape |

Isosceles masses keep the swap 1 ↔ 2 symmetry. We still compute the full
disk: it costs 2× in the cheap stage and gives a symmetry check for free.

## 4. Protocol per start

**Stage 1, double (JS, all pixels).** Two runs, switching Levi-Civita at
1e-13 (P) and 1e-14 (P14), compared every 0.05. Stop at the first of:
- *trusted escape:* both runs' snapshot tests name the same body before the
  runs differ by more than 1e-3 of the size;
- *diverged / disagree:* grey, goes to stage 3;
- *failed / too slow* (step cap, 30 s): grey, goes to stage 3;
- *no escape by t = 1000:* grey, goes to stage 3.

Saved for **every** start (JSONL, one line each; nothing filtered away):
pixel, s, masses, the double initial state y₀ (12 numbers, so stage 3
starts from exactly the same state), code, detection time, divergence time,
the escaping body's v∞ and the binary's a, e at detection, closest approach,
steps, energy drift.

**Stage 2, validation (Julia double-double, 1% of trusted starts).** A
random 1% of stage 1's trusted pixels, rerun as in stage 3. Expected
contradictions: 0. This is the check against correlated errors of P and
P14 (one method, two tolerances). Reported with every map.

**Stage 3, double-double (Julia, grey starts).** B = Feagin14 at 1e-28,
C = Feagin14 at 1e-25, both `Double64`, from stage 1's y₀, no
regularization, cap 120 s per start. Trusted when both settle the same body
before they diverge. Same saved fields.

**General masses.** The escape test becomes the one in `slop/escape-map.ts`
(any masses: reduced masses and Jacobi energies), in JS and in Julia.

## 5. Budget for one night

About 10 hours × 16 threads (4 threads left for the machine).

| stage | per mass ratio | five ratios |
|---|---|---|
| 1: JS, 206k starts | ~15 min | ~1.3 h |
| 2: 1% of trusted (~900 starts, ~8 s each) | ~8 min | ~0.7 h |
| 3: all grey starts (~110k at ~25 s) | ~48 h | impossible |

Stage 3 can't do every grey pixel. Options, decided in §7:
- **a. A coarse double-double layer:** greys on every 8th pixel each way
  (a 64 × 64 sub-grid, ~1.8k greys per ratio, ~1 h each, ~5 h for five).
  This gives the trusted fraction and a coarse picture of where it helps,
  for every ratio.
- **b. Depth for equal masses only:** greys on every 4th pixel (~7k, ~3 h),
  plus option a for the others at every 16th pixel.
- **c. Fewer ratios** (e.g. three) and a finer layer for each.

Stage 3 goes round-robin over the ratios, coarsest sub-grid first. So a run
cut short still has every ratio, at whatever depth it reached. Per-start
costs are from small samples; the pilot (§6) re-measures them, and the
sub-grid is chosen from that.

## 6. Before the night: build, then a 30-minute pilot

**Build** (about 2–3 hours):
1. `slop/escape-sphere.ts`: stage 1 for any masses on the disk grid; JSONL
   per batch of 2,000 pixels; resumable (finished batches are skipped, a
   partial one resumes); progress log every minute.
2. `slop/julia/escape-dd.jl`: stages 2 and 3 for any masses, from stage 1's
   records; same resumable JSONL; per-start time cap.
3. `slop/escape-night.ps1`: runs the stages in order, each resumable; safe
   to kill and restart with the same command.
4. `slop/escape-sphere-plot.ts`: one disk map per ratio (pixels, special
   points, grey reasons, hover), from the saved records.

**Pilot** (N = 64, all five ratios, plus checks):
- equal masses: six-fold symmetry of trusted pixels; agreement with the
  (x, y) grid over D;
- the Pythagorean start (masses 3, 4, 5): mass 3 escapes, leaving 4 and 5
  as a binary (literature.md), closest approach ≈ 4e-4 at t ≈ 15.83;
- energy drift and cost per start, per ratio and per stage; the stage 3
  sub-grid is chosen from these;
- one deliberate kill and restart, to check resuming.

**The machine.** Keep it from sleeping overnight: the Claude app can hold
it awake, or set Windows' sleep to "never" on mains power (your change to
make). Close heavy programs: the earlier crash was during an install, and
we don't know why. Results land in `output/escape-maps/`, gitignored.

## 7. Decisions for Steve

1. **Mass ratios:** the five of §3, or others?
2. **Domain:** the hemisphere with the equal-area disk (§2)? For equal
   masses we also draw the (x, y) triangle view.
3. **Resolution:** N = 512 (206k starts per ratio)?
4. **Stage 3 allocation:** a, b or c (§5)?
5. **Escape-time colouring:** solid colors only, or lighter for later
   escapes as in the first escape map? (Data is saved either way.)

## 8. Choosing refinement vs. computing everywhere, from data (2026-11-18)

Rule from now on: before each stage, decide between iterative boundary refinement
(as in `slop/refine-census.ts`) and computing every pixel by **replaying the
refinement rule on data already computed** and measuring what it would select and
how often its inferences would be wrong. This should have been done before the
first run; it was done afterwards (`node slop/escape-replay-refine.cjs`), on the
complete 512 × 512 double-precision maps, starting from the 64 × 64 grid:

| masses | syzygy-census rule (refine on colour or trust differences): gray pixels selected | strict rule (colour differences only): pixels computed | strict rule: skipped trusted pixels inferred wrong |
|---|---|---|---|
| 1:1:1 | 95% | 15% | 53% |
| 1:1.1:1.21 | 95% | 16% | 45% |
| 1:1.5:2.25 | 91% | 19% | 26% |
| 1:2:4 | 83% | 18% | 16% |

Conclusions: at this resolution the escape maps vary below the coarse grid's
scale, so refinement from N = 64 cannot safely skip pixels (strict rule), and
the full rule selects nearly every gray pixel anyway. Computing every pixel was
right for stage 1, and double-double on every gray pixel is right for stage 3.
Also measured: the double-double rescue rate does not depend on a gray pixel's
neighbourhood (1:1:1: 44–49% with 0 to 8 coloured neighbours), so the order of
gray pixels does not change rescues per hour; and for equal masses the mirror
j ↔ 511 − j is exact on the grid (39,885/39,885 trusted pairs), so double-double
runs only half of 1:1:1 (the 120° rotation does not map grid nodes to nodes).
Before refining beyond 512, repeat this measurement from the 512 data.
