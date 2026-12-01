# Escape engine: the one-page brief

2026-11-23. **This is the document to read.** The long ones are reference material:
`escape-engine-part1.md` (full specification and test tables), `escape-engine-audit.md` (three rounds of
review), `escape-structures.md` (what the experiments measured), `escape-engine.md` (unfinished draft of
the later parts).

## Where we stand (evening of 2026-11-24): the summary

Everything below this section is the chronological log; each claim here has its entry and data file there.

**What exists.**
- Equal masses: the wedge subdivided from a uniform level 11 to level 14 with strand-following
  (`adaptive-wedge14f/`, 15.2 million points).
- (1, 1, 2): uniform level 11 on the lower half disk (6.6 million starts), and one deep window (tiles
  F7 + F8) to level 15. 1:2:2, run as (2, 2, 1): uniform level 10 (1.65 million). (1, 2, 4) and
  (1, 1.1, 1.21): uniform level 9 on the whole disk (823,000 each).
- One figure per ratio in a fixed design (`atlas-*.png`): the whole disk and the Agekyan-Anosova copies it
  needs, in fixed colours (lightest blue, middle red-orange, heaviest green).

**What we now believe, with the measurement behind it.**
- A coloured cell is right: 56,000 sampled at their centres across all runs (some runs share cells),
  at equal masses and at (1, 1, 2); none wrong.
- The four tuned settings (escape rule 0.1 / 5, tolerance 1e-12, end time 1000, stretch limit 1e10) hold
  at all five mass ratios. Thinnest margin: the stretch limit at (1, 1.1, 1.21), a factor 10.
- The more unequal the masses, the more is decided in double and the more is resolved: decided 39 / 45 /
  65 / 62 / 73% for (1,1,1), (1,1.1,1.21), (1,1,2), (2,2,1), (1,2,4). The lightest body escapes most.
- Subdivision: the target must be fixed at the start (a staged run reached 71% where one go reaches 85%); a base
  coarser than level 11 loses much (34 / 68 / 89% from bases 9 / 10 / 11 at the ring centre); following
  strands is cheap (13% more points, 85 to 91% of thick structure); a factor of 16 instead of 4 buys more
  (97%) for 1.6 times the points.
- Thin strands (one or two points wide) are found much less well: 62% with following, 86% with factor 16
  too, on wedge patches; 54% and 62% at the ring centre, where they need a deeper target.
- Cost: about 1.3 to 1.6 ms per start on 16 to 18 threads; each deeper level costs 2.3 to 2.6 times the last.

**NOT COMPARED.**
- The coordinates for unequal masses: we sample evenly on the mass-weighted shape sphere (inherited). It
  is round for every mass ratio, and differs from the geometric sphere by an angle-preserving map with
  area factors up to 2 for (1, 2, 4). The free-fall literature uses the geometric Agekyan-Anosova domain.
- The subdivision's factor 4 at masses other than equal (only following was tested at (1, 1, 2)).
- The chart-switching thresholds at any masses other than equal; and their faster setting is not adopted.
- Double-double as a second pass, and its own stretch limit.

**Known weaknesses.**
- The escape test ignores the numerical error in the energy (KNOWN GAP section).
- The black caps at the equal-mass arc tips are long-lived states that a longer end time does not settle.
- Scores count agreement with a uniform "truth" at the same precision; they do not test double itself.
- The machine restarts for updates about weekly; all runs resume from their files.
- Nothing is committed to git.

**Open decisions.** The cut-off factor and depth for zooms; the coordinates question; whether labels
(syzygy counts) go into the engine; whether to adopt the faster chart thresholds.

## What we are building

A clean Julia library, in `escape-engine/`, that takes a start (a triangle at rest, named by a point of
the disk) and can: integrate its orbit, tell how sensitive the outcome is to the start, and evaluate the
energy of each body relative to the other two. Nothing is imported from earlier code.

## The ideas it rests on

1. **Stretch.** How much the orbit moves when the start moves. One run gives it. It tells us both whether
   double precision can be trusted for that start and whether neighbouring pixels see the same feature.
2. **Escape by energy.** Treat the bound pair as a point: the third body has a conserved energy and
   escapes when it is positive. The first correction is the pair's elongation, averaged over its orbit.
   A body has escaped when that corrected energy clears zero by a margin.
3. **A definite answer is never wrong.** Anything doubtful is reported as uncertain and passed to more
   digits. Thresholds are set from measurements, with a held-out sample.
   **Not yet guaranteed: see "KNOWN GAP" below.**

## Build order (each step: build, run its tests, you see the results, then the next)

1. Number types (values that carry derivatives).
2. Names of starts and the start map.
3. Equations, regularization and the run loop, with the integrator as a replaceable part.
4. Stretch and escape formulas.

Status: 1 and 2 built and tested. In 3, the equations (plain and Levi-Civita) are built and tested; the run
loop (`src/run.jl`), the regularization slot (`src/regularization.jl`), the fixed-time correction and the
two integrators (`src/integrators/`) are built and tested.
Step 4 is built and tested: the stretch formulas (`src/stretch.jl`) and the escape formulas
(`src/escape.jl`). Both were also tested by breaking the code on purpose: stretch 5 of 5 breaks caught
after adding one missing case (exactly perpendicular columns); escape 10 of 10 after adding one (the sign
of the outward speed).

E* along real runs (`estar_along_runs.txt`, every sample in `estar_along_runs-samples.txt`; 2026-11-24):
the 8 pilot starts in double, each run 40 time units past its recorded end. On the 7 that have a body
leaving (pair bound, moving outward, size ratio below 1/10, by rule), E* varies by 0.007 to 0.033 tidal
units over the rest of the run, against 0.10 to 0.36 for E_out + W and 0.07 to 0.30 for E_out. That agrees
with the experimental code's 0.042 on 2026-11-23. One of the 7 (the start that ran to the cap) has a body
far out and moving outward with E* clearly negative (Λ about -23): it is on a long excursion, not escaping,
which is the case the energy test exists to tell apart. Limits: double follows only 5 of these 8 orbits
accurately, so 3 windows are on nearby orbits rather than the named start's; one segment.
The size-ratio condition (`estar_by_ratio.txt`, from the same samples): the "1/10" in the working escape
rule was never chosen by a measurement. Largest later change of E*, in tidal units at the point where the
ratio first stays below the threshold, on the same 7 runs: 0.04 to 0.11 at 0.5; 0.003 to 0.08 at 0.3;
0.007 to 0.033 at 0.1; 0.0007 to 0.006 at 0.02. So E* is already good to about a tenth of a tidal unit at
0.5, and 1/10 is not a special point. At the 0.3 point the six escaping bodies had E* between 15 and 41
tidal units; the returning one had -4.3. Not decided: which ratio to use. Seven runs, one segment.
**The escape rule's two numbers, compared (2026-11-24, `escape_rule.txt`, per start in
`escape_rule-starts.txt`).** All 2,110 level-6 wedge starts, double, each run continued to a much stricter
referee (ratio 0.02, margin 20; these two NOT COMPARED) or t = 1000. Every combination of ratio (0.5, 0.3,
0.2, 0.1, 0.05) and margin (1, 2, 5, 10, 20): **no wrong body and no called body ever turned back, in any
of the 25.** 1,916 to 1,918 starts are called by every combination; about 190 are never called by t = 1000.
The margin makes no visible difference. The ratio changes the mean time of the call by under 5% (211 at
0.5, 215 at 0.1, 222 at 0.05; the referee: 246). Largest later change of E* over the whole wedge, in tidal
units at the call: 0.30 at ratio 0.5, 0.20 at 0.3, 0.145 at 0.2, 0.082 at 0.1, 0.042 at 0.05.
Limits: double only, equal masses, and the known gap (error in the computed E*) is untouched.
**How much stretch double can take (2026-11-24, `stretch_limit.txt`, summary in
`stretch_limit-summary.txt`).** All 2,110 level-6 wedge starts run to the escape rule's call twice: double
(Vern9, with derivatives, 51 s in total) and double-double (Taylor 28, 558 s in total). Among the 1,787
called by both, sorted by the largest stretch double saw during the run: below 1e11, 909 starts, the same
body in every one and call times within 1 time unit in every one. The first call-time disagreement is at
stretch 1.6e11 and the first different body at 6.3e11; above 1e14 more than half disagree. This agrees
with the one-segment result of 2026-11-23. Not established: that double-double is itself right at very
large stretch (it carried no derivatives here).
**The per-start program (2026-11-24, `src/verdict.jl`).** `decide` runs one start until its verdict is
fixed: escaped (body and time), uncertain (stretch passed the limit), undecided (end time reached) or
failed. Settings and their status: ratio 0.1 and margin 5 (compared, above); stretch limit 1e10 (compared,
above); end time 1000 and tolerance 1e-12 (compared on the night of 2026-11-24, below). The "moving outward"
condition was compared too (`outward_condition.txt`): on all 2,110 level-6 starts, 8.6 million step ends,
no body ever met the other three conditions while moving inward, so it changes nothing here; it is kept as
a guard. Tested on recorded starts and by 5 deliberate breaks (all caught after adding one test).
**The runner (2026-11-24, `src/runner.jl`).** `run_many(names, path)` runs starts on all threads and
appends one text line per start as it finishes; the first line records every setting; a second call skips
what is in the file (so an interrupted run continues), and other settings on the same file are refused.
Not built: a lock against two runners on one file. Tested, including an interrupted file.
First whole-wedge run through it (`output/escape-engine/runs/level6-double-t1.txt`, `-t18.txt`): the 2,110
level-6 starts in double with derivatives take 20.1 s on 1 thread and 2.8 s on 18, with identical results.
Verdicts: 839 escaped (40%), 1,210 uncertain (57%), 61 undecided at t = 1000 (3%). Mean time per start:
escaped 5 ms, uncertain 11 ms, undecided 38 ms. The speed-up on 18 threads is 7.2x, not 18x; why is not
measured (this machine reports 20 logical processors).
**The clean engine against the earlier 1024 wedge pipeline (2026-11-24, `compare_old_wedge.txt`).** The
old grid and level 9 are the same 136,991 points. Decided in double: old cheap stage (two runs must agree)
38.6%, clean engine (one run with stretch) 39.2%. Of the clean engine's 53,644 decided points, the old
final verdict (which went up to 64 digits) is the same on 53,636, **different on 0**, and absent on 8.
1,791 points are decided by the clean engine but not by the old cheap stage; the old expensive stages
confirm 1,783 of them and contradict none. 1,083 points the old cheap stage decided are "uncertain" in the
clean engine (stretch past 1e10). The old pipeline reached 88.8% after double-double, 48 and 64 digits.
Of the 3,436 points with no escape by t = 1000 here, the old expensive stages (no end time) decided 2,125:
the end time of 1000 costs about 1.6% of the wedge. Body numbering: old 0, 1, 2 = new 1, 2, 3.
Earlier findings this does NOT re-establish and should not be redone: refinement cannot skip pixels at
coarse scale (`escape-maps.md` section 8, 2026-11-18; a replay from level 6 to 8 on 2026-11-24 found the
same, `replay-6-8.txt`); the fine structure was found in zoom windows with syzygy pair-sequence labels
(`escape-strips.md`).
Not yet done for step 4: the derivative of E* through a chart, checked against a run.

Watching a run (2026-11-24): `run_to(...; observe = f)` calls `f(t, y)` after every completed step and
stops the run if it returns true. Inside a chart the state it is given has the fixed-time correction
applied. Speed gate (`speed-hook.txt`): bit-identical results, times within 1.6% of the code without it.
This is what the per-start program will use to record along a run and to stop at the verdict.

Tests: `julia --project=escape-engine escape-engine/test/runtests.jl` is the fast tier (322 checks, about 25 s).
Adding the argument `slow` runs the loop's full tests for both integrators in both number types (61
checks, 3 minutes, mostly compiling). Results are written to `output/escape-engine/tests/`.

Then, designed properly only once those exist: the per-start program, the runner, calibration across the
wedge, and the first map.

## Decided on 2026-11-23, with the data

Everything is built so that each of these is one replaceable part.

| Slot | Choice | Replaced by |
|---|---|---|
| Integrator, double | Vern9 (library OrdinaryDiffEq) | passing another method to the run loop |
| Integrator, double-double | Taylor (library TaylorIntegration, fast path) | the same |
| Regularization | switching Levi-Civita (in at 0.1, out at 0.2) | another equations file and chart rule |
| Derivatives | ForwardDiff numbers | the number type of the start |

The data (all in `output/escape-engine/experiments/`; scripts in `escape-engine/experiments/`):

- **Integrator** (`pilot.txt`): 8 real starts from one segment, run on the regularized equations to end
  times 11 to 1,000. Double: the Runge-Kutta methods are within about 15% of each other, Vern9 slightly
  ahead, Taylor about 2x slower. Double-double: Taylor about 3.7x faster than Vern9 at equal error;
  Feagin12 second, within about 1.5x of Taylor. The hand-written DOP853 ties the library's in double and
  is about 5x slower than Taylor in double-double: retired, not deleted.
- **Regularization** (`regularization.txt`): the same integrator with the chart rule on and off.
  Regularized is 2x to 9x faster in both number types, 40 to 1,400 times more accurate in double at the
  same tolerance, and in double the plain equations failed on 2 of 8 starts when carrying derivatives and
  got worse as the tolerance was tightened.
- **Derivatives** (`derivative_gate.txt`): a three-body run through two chart visits; carried derivatives
  match differences of independent double-double runs to the truth's limit (3e-12, 2e-11). Leaving out
  the fixed-time correction gives errors of 0.1 to 1.9.

Limits of this evidence: 8 starts, one segment; 5 of them usable for accuracy in double; one has no truth
even in double-double. Not compared: other regularizations, other switching thresholds, other
double-double libraries. The Taylor package needed three workarounds that reach into its internals
(`experiments/adapters.jl`); if that becomes a burden, Feagin12 or a hand-written Taylor is the fallback.

## Speed

Speed is a requirement (long surveys). Any change to the loop, the equations or the adapters goes through
`experiments/speed.jl <label>`: time, memory allocated per step and a fingerprint of the result, on three
real starts. Results must be bit-identical and times within the noise between two runs of the same code
(measured: 1 to 4%, once 7%).

Measured on 2026-11-23 (`speed-base1.txt`, `speed-base2.txt`, `speed-stageA.txt`), one thread:

| Case | Loop as first written | Restructured loop |
|---|---|---|
| Vern9 double, end time 151 | 2.01 ms | 1.44 ms |
| Vern9 double, end time 1,000 | 8.74 ms | 6.47 ms |
| Vern9 double + derivatives, end time 1,000 | 18.7 ms | 15.6 ms |
| Taylor double-double, end time 151 | 162 ms | 161 ms |

- The first loop added 30 to 45% on top of the integrator (a run-time lookup on every step, and an array
  created per step inside a chart). Restructured, a Vern9 step in the loop costs 0.55 to 0.62 microseconds
  against 0.53 for Vern9 alone, and memory per long run fell from 2,900 kB to 104 kB.
- Reusing one library integrator across legs, instead of creating one per leg, was worth a further 23%
  (in the "first written" column already).
- Taylor in double-double did not change (within noise): a Taylor step there costs 90 to 110
  microseconds, so the loop was never a visible part of it.

Where a Vern9 step's time goes (`hotloop-base.txt`): our equations function is 27 to 47% of it; the rest
is the library's own work on the state. So tightening the equations function is the smaller prize.

**Speed-up found but not adopted: a fixed-size state.** Holding the state as a fixed-size value
(StaticArrays) instead of an array, same Vern9, plain equations, 300 steps (`static_probe.txt`):
two runs of the probe gave 10% and 15% faster in double (about 550 to 485 ns per step), and 38% and 44%
faster with two derivatives (about 1,245 to 704-768 ns per step), which is the map's main workload. Decision 2026-11-23: leave arrays for now. Adopting it means
the state changes type through the equations, the chart conversions, the loop and the Vern9 adapter (the
Taylor package needs arrays, so its adapter would convert at the edges). Results would not be
bit-identical (step sizes differ slightly), so its gate is accuracy against the truths, not fingerprints.
The probe is outside the loop, on plain equations and one start; the gain through the loop and the chart
equations is not measured.

Not yet measured: many threads. Other candidates, untested: tighten the equations function; why the Taylor
path allocates 2,800 to 7,000 bytes per step.

## The map in double, and how to subdivide (night of 2026-11-24)

Data: `output/escape-engine/runs/wedge-double.txt` holds every wedge point of lattice levels up to 11
(2,195,100 starts), in double with derivatives, run through `run_many`. Pictures per level in
`output/escape-engine/pictures/`. Level 9 took 2.8 min, level 10 10.6 min, level 11 42.9 min on 18
threads (1.55 ms per start); level 12 would take about 2.8 hours, so level 11 is the last uniform level.

**Decided and resolved, by level** (`resolved-11.txt`). "Resolved" = decided, and every grid neighbour is
decided with the same body.

| level | points | decided | resolved |
|---|---|---|---|
| 6 | 2,110 | 39.8% | 2.5% |
| 8 | 34,181 | 39.2% | 4.1% |
| 9 | 136,991 | 39.2% | 5.7% |
| 10 | 548,506 | 39.2% | 7.6% |
| 11 | 2,195,100 | 39.2% | 9.4% |

The decided share is the same at every level; most of it is speckle (strips thinner than the grid). The
resolved share grows by about 1.8% of the wedge per level.

**The stretch predicts resolution, wedge-wide.** With P = grid spacing x sideways stretch at the escape
call, the share of decided points whose neighbours all agree at level 10: 92% for P < 0.01, 70% for
0.03-0.1, 46% for 0.1-0.3, 10% for 0.3-1, 1-2% above 1. The decided points are spread about evenly in
log P, which is why each level resolves a similar slice. (Derived, not measured: resolving all 39% would
take about 27 levels, where double's stretch limit also sits.)

**Subdivision rules compared by replay on the uniform data, no new runs** (`replay-*.txt`,
`replay2-*.txt`; scripts `experiments/replay.py`, `replay2.py`):
- "Split when corners disagree" (the syzygy census's rule) needs 51-71% of the points and gains little:
  the mix of colour and black is the same at every scale, so there is no boundary to chase. This repeats
  the finding of `escape-maps.md` section 8 (2026-11-18), now also at fine scale.
- Black cells do hide structure: that rule misses 16% of all decided points.
- **The stretch-guided rule** (split a cell when a decided corner has 0.1 <= P < 0.1 x factor x
  2^(levels left), or when corners disagree and one is already resolved), scored by the resolved
  structure found at the fine level:

  | from -> to | factor | points computed | resolved structure found |
  |---|---|---|---|
  | 8 -> 10 | 1 / 2 / 4 / 32 | 12.9% / 15.8% / 18.6% / 26.6% | 90.1% / 95.1% / 97.3% / 98.5% |
  | 9 -> 11 | 1 / 2 / 4 | 12.9% / 15.6% / 18.0% | 92.5% / 96.4% / 97.8% |
  | 7 -> 10 | 1 / 2 / 4 | 7.3% / 9.9% / 12.3% | 83.9% / 90.4% / 93.9% |
  | 6 -> 10 | 4 / 32 | 8.6% / 13.3% | 86.4% / 90.8% |

  Chosen: resolved threshold 0.1 (compared with 1, 10, 100: fewest wrong predictions) and factor 4
  (returns flatten beyond it). A finished cell is coloured only if all its corners are decided with the
  same body and P < 0.1. Starting from a coarser base loses strips no base point lands on, so the base
  is the finest uniform level.
- Implemented in `src/refine.jl` (tested; its point counts equal the independent Python replay's exactly:
  `experiments/refine_check.jl`). Driver: `experiments/adaptive.jl`.

**The adaptive run of the whole wedge, level 11 to 13** (`output/escape-engine/runs/adaptive-wedge/`:
`level-12.txt`, `level-13.txt`, `split-*.txt`, `finished-*.txt`, `summary.txt`; pictures
`adaptive-wedge-*.png`). 1,181,240 new points at level 12 (17.9% of that level's uniform count, as the
replay predicted) and 2,754,360 at level 13: 3.94 million in 81 minutes, 1.2-1.3 ms per start. Cells
split: 335,531 of 2.2 million at level 11, 792,017 at level 12. Cells finished as resolved (coloured):
162,147 / 152,067 / 572,298 at levels 11 / 12 / 13, together 10.7% of the wedge's area. Continued to
level 14 with `adaptive_extend.jl` (decisions up to 13 replayed from the files, "levels left" then
counted to 14; slightly less complete than a fresh run to 14 would be). Level 14 is planned at 6,918,731
points. Coloured cells checked at their centres, which the run never computed (`cell_check-wedge.txt`):
3,000 sampled at each of levels 11, 12, 13; 8 centres lie outside the wedge (cells on its edge); of the
other 8,992, every centre escapes with the cell's body, none with another, none undecided.
Level 14 done: 2,007,451 level-13 cells split, 6,918,731 points in 146 minutes (1.27 ms per start);
2,060,627 level-14 cells coloured; 3,000 of them checked at their centres, all 3,000 the cell's body
(`cell_check-wedge.txt`; levels 11-13 kept in `cell_check-wedge-11-13.txt`). Coloured area is now 12.2%
of the wedge (10.7% at level 13): the last level added 1.5% of the area for 6.9 million points, against
1.6% for 2.75 million at level 13. Each further whole-wedge level costs about 2.5 times the one before
for about the same gain, so whole-wedge subdivision stops here; deeper work goes to windows. Total
adaptive points 11 to 14: 10.85 million; a uniform level 14 would be about 140 million.

**A window taken deeper: arc tips, level 14 to 16** (level-11 a 1024-1152, b -1024 to -896;
`adaptive-tips/`, picture `window-tips.png`, 4096 x 4096; drawn by `picture_window.py`). Continued from
the whole-wedge files with `ADAPTIVE_FROM=wedge ADAPTIVE_STAGES=13,14` (the wedge run was made in two
stages, and the replay must use each stage's own target; a one-stage replay asked for points never
computed and failed). 548,806 points at level 15 and 1,199,225 at level 16, 36 minutes. Area of the
window in coloured cells, added by level 11 / 12 / 13 / 14 / 15 / 16: 1.6 / 2.0 / 5.2 / 7.6 / 5.5 / 3.1%,
total 24.9%. The gain per level peaks at level 14 and falls after, while the points per level keep
growing 2.2 to 2.4 times. Coloured cells checked at their centres: 2,000 at each of levels 15 and 16, all
4,000 the cell's body (`cell_check-tips.txt`). Not known: how much of the remaining 75% is strips too
thin for double (stretch limit) and how much the rule declined to split.

**The rule does worse on the rings** (window level-11 a 1092-1188, b -252 to -156; `adaptive-rings/`,
`window-rings.png`; 97,118 + 223,421 points, 8 minutes). Coloured cells are only 4.5% of the window at
level 16 (added per level 11-16: 0.0 / 0.9 / 0.4 / 0.7 / 1.5 / 1.0%); 2,000 checked at each of levels
15 and 16, all 4,000 correct. The picture shows fragments of rings, not rings. Measured against the
uniform level-13 window of the same region (`itinerary-rings13.txt`): 2.9% of its points are resolved
(decided, 4 neighbours agree); the adaptive run computed 19.4% of the window's level-13 points and
reached 84.5% of the resolved ones (3,571 of 4,224, counting those inside coloured cells; 64% counting
computed points only, which was my first, wrong, way of scoring). The replay on whole-wedge data had
given 86-98%. At the ring centre at level 16 it is far worse (next paragraph). Not tested:
why (rings narrower than the level-11 base so no corner lands in them, or the factor-4 limit); a finer
uniform base inside such windows; other factors here.

**Cause found: extending a run in stages loses structure. The target must be fixed at the start.**
Truth: the uniform level-16 ring-centre window (`itinerary-ringcore16.txt`, 263,169 points, 43,999
resolved). Same rule in every row; patch = level-11 a 1128-1160, b -216 to -184, four times the truth's
area (`score_window.py`, `uniform_patch.jl`, `adaptive-ringcore-b11/12/13/14/`):

| run | resolved points reached (computed, or inside a coloured cell) | share of the truth window computed | new points in the patch |
|---|---|---|---|
| base 11, in stages (target 13, then 14, then 16) | 15.9% | 3.4% | (the wedge and rings runs) |
| base 11, target 16 in one go | 88.9% | 19.2% | 157,766 |
| base 9, target 16 in one go | 33.7% | 7.5% | 83,783 |
| base 10, target 16 in one go | 68.3% | 14.9% | 112,015 |
| uniform base 12, target 16 | 94.0% | 21.2% | 230,777 |
| uniform base 13, target 16 | 95.6% | 23.6% | 252,064 |
| uniform base 14, target 16 | 97.7% | 29.3% | 308,880 |

The rule splits a cell when its strip should resolve "within the levels left"; with a near target that
window is narrow, the cell is finished, and a later extension never comes back to it. So staging, not
the base level, caused the miss; a finer base buys 5-9 points more for 1.5-2 times the points.
A coarser base loses a great deal here: base 9 reaches a third, base 10 two thirds, base 11 nine tenths
(one region, the ring centre, whose rings are fine; not measured elsewhere). The base 9 and 10 runs were
seeded with base 11's points; they are scored on the points they asked for (`adaptive-ringcore-b*-used/`).
The same score for the one-go whole-wedge run 11 to 13 against the uniform level-13 windows: arc tips
97.7% of 24,710 resolved points, rings 84.5% of 4,224. In all seven scorings, no truth point inside a
coloured cell has another verdict (0 of 24,257 in the tips window; 0 of 17,597 to 18,893 at the ring centre).
The rings window redone in one go, base 11 to target 16 (`adaptive-rings1/`, `window-rings1.png`;
seeded with the 373,754 points already computed there, 725,724 new, 16 minutes): the rings are now
drawn as rings. It reaches 88.9% of the resolved points of the level-16 ring-centre truth and 96.6% of
the level-13 rings truth (staged: 15.9% and 84.5%); coloured cells are 6.4% of the window (staged 4.5%).
Coloured cells checked at their centres: 2,000 at each of levels 15 and 16, all 4,000 correct.
Consequences: (1) the whole-wedge level 14 (staged 13 then 14) and the tips and rings windows to 16 are
correct where coloured but incomplete; (2) `adaptive_extend.jl` should not be used to go deeper; a deep
run must start from the base with its final target; (3) how much the whole-wedge level-14 map lost is
not measured (no uniform level-14 truth outside the labelled windows). Not tested: one-go runs to
targets above 16; whether an extension that re-examines finished cells recovers everything.

**Cross-checks of the decided points.** Against the earlier 1024 pipeline at level 9: no contradiction
(above, under "The clean engine against the earlier 1024 wedge pipeline"). A hashed sample of decided
points from all levels up to 11, rerun in double-double with Taylor (`dd_sample.txt`): 2,215 points, the
same body on all 2,215. The time of the call differs by up to 7 time units: runs are examined at step
ends only, and Taylor's steps are long, so a recorded escape time is only as fine as the step.

**Tolerance and end time, compared** (`settings_compare.txt`; the 2,110 level-6 starts, scored against the
earlier pipeline's final verdicts; cost in integration steps). Tolerance 1e-14 / 1e-13 / 1e-12 / 1e-11 /
1e-10: decided 834 / 837 / 839 / 842 / 841; wrong 0 / 0 / 0 / 0 / 1; steps 11.1 / 8.3 / 6.3 / 4.9 / 3.8
million. Kept: 1e-12 (two decades from the first wrong answer; 1e-11 would save 22% of the steps and was
right on this sample, untested beyond it). End time 250 / 500 / 1000 / 2000 / 4000: decided 820 / 835 /
839 / 844 / 846, none wrong; steps 5.5 / 5.9 / 6.3 / 6.8 / 7.5 million. Kept: 1000.

**Chart-switching thresholds, compared; a speed-up found and NOT adopted** (`chart_thresholds.txt`; the
2,110 level-6 starts; cost in steps). Enter / leave at 0.02/0.04, 0.05/0.1, 0.1/0.2 (in use), 0.1/0.4,
0.2/0.4, 0.4/0.8: decided 837 / 837 / 839 / 838 / 839 / 840, none wrong; steps 9.9 / 7.8 / 6.3 / 5.5 /
5.1 / 4.4 million. So 0.4/0.8 gives the same verdicts with 30% fewer steps than the inherited 0.1/0.2.
Not adopted yet: it changes results in files already written; a step inside a chart may cost more; the
time has not been measured on an idle machine; values above 0.4/0.8 were not tried. With no
regularization at all: 607 of 2,110 runs failed, 16 of the 618 decided were wrong, 59 million steps.

**Labels, as an experiment (not in the engine).** `experiments/itinerary.jl` uses the run loop's hook to
detect syzygies (sign changes of the triangle's area between step ends) and builds the bound-pair label
of `escape-strips.md`: runs of at least 4 syzygies alternating between two bodies become a pair token with
its count, then the escaper, e.g. "13x11,23x25,13x9,>2". Checked on the rings window of the earlier work
(level-9 a 273-297, b -63 to -39; 9,409 level-11 points; `itinerary-rings.txt`): the commonest label is
13, 23, 13, >2; its first count is 11 on 1,220 of 1,229 starts; its middle count takes the odd values 21
to 65 with 30-70 starts each, and the earliest escape rises from about 55 (count 25) to 86.2 (count 65).
The earlier notes record 11, then 25, 27, ... 65, and t from about 57 to 87. Limits: syzygies are seen at
step ends only; even counts appear as stragglers (1-8 starts each). The same window at level 13
(148,225 starts, `itinerary-rings13.txt`, pictures `labels-rings13-*.png`): the rings are plainly
visible; 19,661 starts carry the ring label, first count 11 on 19,563 of them; middle counts 21 to 65 in
steps of 2 with 500-1,100 starts each (18,496 odd against 1,165 even), earliest escape rising from 53 to
86; then 47 starts at 67 and 8 at 69, where the earlier notes record a plateau at 67 at the centre. The earlier zoom windows, in level-9
coordinates, and the decided share tonight against the earlier runs: `windows_check.txt`.

**Arc tips, labelled, level 13** (level-13 a 4432-4816, b -5872 to -5488; 148,225 starts;
`itinerary-tips13.txt`, pictures `labels-tips13-*.png`). 72,727 decided (49.1%), 61,822 uncertain, 13,676
not decided by time 1000. 136 label shapes; the commonest are 13,>2 (33.5% of decided), 13,23,>1 (11.4%),
23,>1 (9.5%), 23,13,23,>1 (8.6%), 13,12,>3 (8.4%). Each arc tip is a solid tongue of one label (13,>2)
and ends in a solid black cap. The cap is not noise: 10,013 points have all 8 neighbours black; 6,648 of
them are "not decided by 1000" with small stretch (median about 1,900) and one pair token with a count
near 1,230 (a long-lived triple: pair 1-3 with body 2 staying near). Tested (`experiments/long_time.jl`,
`long_time-tips13.txt`): 60 of those 6,648, evenly spaced, rerun with end time 20,000 and nothing else
changed: 16 escaped (9 body 2, 7 body 1; times 1,100 to 7,100), 40 became uncertain (stretch reached
1e10 at times 1,300 to 15,500), 4 still not decided at 20,000. So a longer end time does not turn the
caps into clean colour: they are long-lived states that later break up chaotically. Not tried: which
label the 16 escapes have; double-double on the caps; end times between 1,000 and 20,000.

**Ring centre, labelled, level 16** (level-16 a 36352-36864, b -6656 to -6144, i.e. the earlier
"ringcore" window; 263,169 starts; `itinerary-ringcore16.txt`, pictures `labels-ringcore16-*.png`).
104,515 decided (39.7%), 147,876 uncertain, 10,778 not decided by 1000. The ring label 13,23,13,>2 is 35%
of the decided, first count 11 on all 36,587. Middle count: 63 on 8,551 starts (earliest escape 84.4), 65
on 24,237 (86.1), 67 on 2,194 (94.6). The rings do not end at 67, where the earlier notes record a
plateau: inside the thick 65 ring the picture shows about twenty thinner concentric rings closing on a
centre, and the ring label continues with middle counts 71 to 102 (20-60 starts each, both parities,
earliest escape rising from 105 to about 140). The inner rings are a few points wide at level 16, so
their counts are not resolved here; the other labels inside (13,23,13,23,>1 at 15.7%, etc.) are not
sorted by ring yet.

**What the staged whole-wedge level 14 lost** (`experiments/staging_loss.sh`, `staging_loss.txt`). Six
patches of 32 x 32 level-11 cells at seeded random places in the wedge; each run uniformly at level 14
(66,049 points, the truth, `runs/truth14/`), and from base 11 to 14 in one go (`adaptive-onego14-*`).
Summed over the six (11,642 resolved truth points): the staged run reaches 71% (8,308) knowing 7.8% of
the patch points; the one-go run reaches 85% (9,939) knowing 10.4%. Per patch the one-go share is
54 / 97 / 84 / 11 / 65 / 82% (the 11% patch has 9 resolved points). No truth point inside a coloured
cell has another verdict. So the wedge is being redone in one go (`adaptive-wedge14/`, seeded with the
staged run's points). A bug of mine on the way: `score_window.py` read runner files, which store
reduced names, as if every row were at one level; the first scores were garbage and were discarded.

**The clean whole-wedge map, base 11 to 14 in one go** (`adaptive-wedge14/`, pictures
`adaptive-wedge14-full.png`, `-8000.png`; this replaces `adaptive-wedge/` as the map). New points
1,476,715 / 3,443,360 / 8,520,932 at levels 12 / 13 / 14: 13.44 million, of which 10.85 million were
reused and 2.59 million run (70 minutes). On the six truth patches it reaches 9,939 of 11,642 resolved
points (85.4%), exactly what the patch runs predicted; no truth point inside a coloured cell has another
verdict. Coloured cells 162,147 / 152,091 / 573,489 / 2,100,169 at levels 11-14: 12.25% of the wedge's
area, against 12.2% staged. So the extra points did not add coloured area; they went to strips that are
resolved point by point but too thin to fill whole cells. Coloured cells checked at their centres: 3,000
per level, 11,992 valid centres, all the cell's body (`cell_check-wedge14.txt`).

**Why the map leaves gaps in strands** (Steve noticed dashed strands; `experiments/diagnose_gaps.py`,
`diagnose_gaps-wedge14.txt`). For each resolved truth point the run missed: the unsplit cell containing
it, what the rule saw at its corners, and whether an edge-neighbour cell was split. Ring centre (base 11
to 16, 4,896 missed) and four wedge patches (base 11 to 14, 1,614 missed):
- the containing cell is a base-level cell in 66% (ring centre) and 87% (patches) of misses;
- a neighbouring cell of the same level was split for 77% (ring centre) and 68% (patches; per patch
  89 / 82 / 65 / 28%): the strand was found next door and not followed;
- what the corners showed: a corner has the strand's body but P at or above the rule's limit ("will not
  resolve in the levels left") 50% and 68%; corners decided but none with the strand's body 46% and 17%;
  all corners black 3% and 14%.
Two weaknesses, then: the rule never re-examines a cell when a neighbour's split puts new points on the
shared edge, and the upper limit (factor 4) passes over cells that do hold resolvable structure.
Pictures: three styles now exist (`picture_adaptive.py`: blocks; `dots`; `dim`, which Steve prefers so
far: blocks darkened by how coarse the sample is).

**Following strands, first measurement** (`refine(...; follow = true)`, off by default; tests
"refine 5"; `ADAPTIVE_FOLLOW=1` in `adaptive.jl`). After a level's splits, each unsplit neighbour of a
split cell is tested again with the computed points on the shared edge counted as extra corners, and so
on until no cell joins. Ring-centre patch, base 11 to 16 (`adaptive-ringcore-f11/`): 94.7% of the
resolved truth points against 88.9% without, for 201,260 new points against 157,766 (28% more); no
truth point inside a coloured cell has another verdict. For comparison a uniform base 12 gave 94.0% for
230,777 points. In the constructed test the gain is 154 strip points against 108. The six wedge patches
and the rule's upper limit (factor 16, 64) are compared in `gap_fixes.sh` (running when this was written).

**The two gap fixes compared** (`gap_fixes.sh`, `gap_fixes.txt`; six level-14 truth patches, 11,642
resolved points; base 11 to 14 in one go; a uniform level 14 on the patches would be about 390,000 new
points). No variant has a truth point inside a coloured cell with another verdict.

| upper limit (factor) | follow strands | resolved points reached | new points | points against factor 4, no follow |
|---|---|---|---|---|
| 4 (in use) | no | 85.4% | 34,292 | 1.00 |
| 4 | yes | 90.9% | 38,916 | 1.13 |
| 16 | no | 92.6% | 52,932 | 1.54 |
| 16 | yes | 97.0% | 61,316 | 1.79 |
| 64 | no | 94.6% | 70,964 | 2.07 |
| 64 | yes | 98.2% | 83,610 | 2.44 |

Following is the cheaper fix: 5.5 points for 13% more work; raising the factor to 16 buys 7 points for
54% more. Together (factor 16, follow) 97% for 1.8 times the points. **Decided by Steve, 2026-11-24: follow
strands, factor 4.** `adaptive.jl` now follows by default (`ADAPTIVE_NOFOLLOW=1` turns it off; the six
patch runs named `gap-f*-follow0-*` were made with it off). Factor 16 with follow is kept in mind for windows.

**The whole wedge with strand-following, base 11 to 14** (`adaptive-wedge14f/`; this is now the map;
pictures `adaptive-wedge14f-full.png`, `-dim.png`, `-8000.png`, sheet `sheet-wedge14f.png`). Points
1,569,061 / 3,830,589 / 9,787,581 at levels 12 / 13 / 14: 15.19 million, 13% more than without following
(13.44 million); following took 41 / 46 / 27 rounds and added 92,346 / 111,288 / 179,042 points. On the
six truth patches it reaches 10,597 of 11,642 resolved points (91.0%; without following 85.4%, staged
71%); per patch 87.5 / 98.4 / 96.2 / 11.1 / 67.0 / 85.3%; no truth point inside a coloured cell has
another verdict. Coloured cells 161,647 / 152,639 / 577,553 / 2,186,628: 12.3% of the wedge's area.
Coloured cells checked at their centres: see `cell_check-wedge14f.txt`.

**What the score does not see** (pictures `follow-patch3.png`, `follow-ringcentre.png`: the runs beside
the uniform truth). On a wedge patch the pictures agree with the scores: strands dashed cell by cell,
fuller with following, nearly continuous with following and factor 16. At the ring centre both runs
miss every one of the roughly twenty thin rings inside the thick ring, which the level-16 truth shows
plainly, yet they score 89% and 95%. Reason: "resolved" means decided with all 4 neighbours the same
body, so a strand one or two points wide is never counted, and missing it costs nothing. The scores are
fair for strands several points wide and blind to thinner ones. Not done yet: a second score that
counts thin strands (agreement along the strand only); the ring centre with a deeper target, where the
rule's limit should let those rings in.

**A score for thin strands** (`score_window.py`, last line of its output). Thin = the middle of five
points in a row of one body (across, up or diagonal) that is not resolved on all four sides. A first
version with three in a row was wrong and discarded: in the chaotic sea three in a row happens by chance
for several percent of points, about as many as it counted. Thin points reached:
ring centre (6,475 thin points, base 11 to 16): 44% cell by cell, 54% with following;
wedge patches 2, 3, 6 (5,395 thin points, base 11 to 14): 53% without following, 62% with (the map
`adaptive-wedge14f`), 86% with following and factor 16 (per patch 87 / 98 / 82%);
(1, 1, 2) patch 2 (8,989 thin points, base 10 to 13): 45% plain, 58% with following.
So thin strands are found much less well than thick ones (91% with following), and for them raising the
factor to 16 matters more than following.
Ring centre with following and factor 16 (`adaptive-ringcore-f16/`, 272,064 new points against 201,260
with factor 4): resolved 97.8% (94.7%), thin strands 62.2% (54.4%). So at the ring centre factor 16 buys
8 points of thin strands for 35% more work, and 38% of the thin strands there are still missed: those
rings need a deeper target, not a looser cut-off. The stretch limit at (2, 2, 1), finished the same hour: with
1e10 double settles 3,992 of 6,361 (63%), none contradicted; smallest stretch with a different body 1.5e12.

**Zoom candidates** (Steve, 2026-11-24: pick regions for future deep zooms, do not run them yet).
`contact_sheet.py` draws the map with a grid of 1024-pixel tiles named like H12 (`sheet-wedge14.png`),
saves each tile at full resolution (`sheet-wedge14-tiles/`), and lists each tile's window in level-11
coordinates, as `adaptive.jl` takes it (`experiments/sheet-wedge14.txt`, and `sheet-wedge14f.*` for the
map with strand-following). Equal-mass tiles chosen: none yet.
Chosen by Steve, 2026-11-24, at equal masses, from `sheet-wedge14f.png` (windows in level-11 coordinates,
a0 a1 b0 b1; each 128 x 128 base cells): first I3 (1024 1152 -384 -256), D4 (384 512 -512 -384), F6
(640 768 -768 -640); then, if and when there is time, D3 (384 512 -384 -256) and M6 (1536 1664 -768 -640).
Dry counts (`window_estimate.jl`), cells split outright at level 11 for targets 15 / 16 / 17 / 18:
I3 41 / 46 / 49 / 52% (49.5% of base points decided, 10.6% resolved); D4 24 / 29 / 33 / 37% (37.1%, 6.0%);
F6 28 / 32 / 36 / 39% (37.1%, 3.2%). For scale, the ring-centre patch (1,024 cells, 42% split at
target 16) took 201,260 points to level 16 with following.
Chosen by Steve, 2026-11-24, at masses (1, 1, 2): tiles F7 and F8 together of `sheet-masses-1-1-2-level-11.png`
(`contact_sheet_disk.py`), i.e. the window a -767 to -511, b -2049 to -1537 in level-11 coordinates
(256 x 512 starts; the bottom runs off the disk). Dry count there (`window_estimate.jl`): 104,415 cells,
51% of base points decided, 7.3% resolved by the stretch; cells the rule splits outright at level 11 for
targets 13 / 14 / 15 / 16 / 17: 21 / 26 / 31 / 37 / 42%.
Windows already studied: rings (level-11 a 1092-1188, b -252 to -156), ring centre (1128-1160, -216 to
-184), arc tips (1024-1152, -1024 to -896).

**What the wedge is, on the shape sphere and in the Agekyan-Anosova domain** (asked by Steve; figures
`wedge-guide.png` by `figure_wedge_guide.py`, `anosova-D.png` by `picture_anosova.py`). Shape sphere
coordinates as in `src/startmap.jl`: s3 = 1 is the equilateral (Lagrange) shape, the equator s3 = 0 is
the collinear shapes, and with longitude φ the angle of (s1, s2): Euler with 3 midway at φ = 0,
collision 2-3 at -60, collision 1-3 at +60, collision 1-2 at 180, the other Euler points at ±120
(equal masses). The wedge is the spherical triangle with vertices Lagrange, Euler (3 midway) and the
2-3 collision: bounded by the meridian φ = 0 (isosceles, 3 at the apex: the picture's top edge), the
meridian φ = -60 (isosceles, 1 at the apex: the slanted edge) and the equator between them (the curved
edge). Angles 60, 90, 90 degrees; one twelfth of the sphere; a fundamental domain of the 12 symmetries
(6 relabellings, and the mirror). The picture is its Lambert equal-area projection from the Lagrange
point, so equal areas of picture are equal areas of the sphere. In the wedge bodies 1 and 2 are the
farthest pair and body 3 is nearer body 2. Start map frame: 1 and 2 on a horizontal line (1 on the
right), 3 below.
Map to the Agekyan-Anosova domain D (farthest pair at (∓1/2, 0), third body at (x, y), x ≥ 0, y ≥ 0,
(x + 1/2)² + y² ≤ 1), with body 1 at (-1/2, 0), body 2 at (1/2, 0), body 3 at (x, y):
x = -(√3/2) s2 / (1 + s1), y = (√3/2) s3 / (1 + s1): the stereographic projection of the same spherical
triangle from the 1-2 collision point, scaled by √3/2. Checked on 2,000 random wedge points against the
triangle itself: largest difference 3e-16, all inside D. Lagrange goes to (0, √3/2), Euler to (0, 0),
the 2-3 collision to (1/2, 0); top edge to x = 0, curved edge to y = 0, slanted edge to the arc of D.
Stereographic is conformal, not equal-area: areas in D are those of the sphere times (1 + s1)^-2 up to
a constant, and s1 is 0 at Lagrange, 1/2 at the 2-3 collision, 1 at Euler. So D shows the Lagrange
corner at 2.25 times the area scale of the collision corner and 4 times that of the Euler corner.

**Correction: the centre of the disk is equilateral only for equal masses** (asked by Steve; checked with
`start_state`). The disk is the mass-weighted shape sphere seen from its pole, and at the pole
r_ij² ∝ 1/m_i + 1/m_j. Centre triangle r12 : r13 : r23 and where the equilateral start actually is:
(1, 1, 1): 1 : 1 : 1, at the centre. (1, 1.1, 1.21): 1 : 0.978 : 0.954, equilateral at (u, v) =
(-0.048, 0.028), 3.9% of the radius out. (1, 1, 2): 1 : 0.866 : 0.866, equilateral at (-0.202, 0), 14%
out, on the mirror line. (1, 2, 4): 1 : 0.913 : 0.707, equilateral at (-0.340, 0.182), 27% out.
Likewise the Euler and collision points on the rim are evenly spaced only for equal masses. Earlier
statements here and in the earlier plan ("centred at the Lagrange point") hold for equal masses only;
the comment in `src/names.jl` is corrected. `in_open_disk` still leaves out the centre point, which for
unequal masses is an ordinary start; one start, harmless. The equilateral start is not left out
anywhere; a run from it would end in triple collision.

**OPEN, for serious thought (Steve, 2026-11-24): which coordinates for unequal masses.** We compute on the
mass-weighted shape sphere (inherited from the earlier pipeline; NOT COMPARED with an alternative). On
it the same point is a different triangle for different masses. The alternative is the geometric shape
sphere (shapes assigned as if the masses were equal: centre equilateral, collisions evenly spaced, same
point = same triangle for any masses). Literature, from a search on 2026-11-24: Montgomery and Moeckel
use the kinetic-energy (mass) metric for theory; the free-fall numerical surveys (Agekyan and Anosova,
Tanikawa and Umehara, Li and Liao 2019 incl. unequal masses) use the purely geometric domain D. Not
confirmed in a source: that Montgomery states the equilateral points are at the poles only for equal
masses (our own calculation shows it). Pictures made by re-projection of the (1, 1, 2) level-10 data,
no start recomputed, each script checking its mapping against the triangles:
`masses-1-1-2-geometric.png` (`picture_geometric.py`: as computed beside the geometric disk) and
`masses-1-1-2-anosova.png` (`picture_anosova_masses.py`). For unequal masses D is no longer one
fundamental domain: there is one copy per assignment of the bodies to the roles (left end, right end,
inside), six in general and three when m1 = m2. Limits of the re-projections: nearest computed lattice
point, so regions the map stretches are blocky (visible along the bottom edge of the D copies, which is
the rim of the disk); a map meant for these views should perhaps be sampled in them. To decide: the
coordinates to sample in, and the ones to draw in.
Facts for that decision, checked numerically (300 random points per ratio, away from the 1-2 collision):
our disk is the equal-area (Lambert) picture of the mass-weighted sphere, so equal areas of the disk are
equal areas of that sphere, for any masses. The map from the geometric sphere to the mass-weighted one
preserves angles (its two stretch factors agree to 6 digits everywhere; it is a Möbius map, since
changing the mass weights is a linear change of the Jacobi coordinates) but not areas: the area factor
ranges over 0.90-1.12 for (1, 1.1, 1.21), 0.69-1.48 for (1, 1, 2), 0.45-2.18 for (1, 2, 4) on the points
sampled. For (1, 1, 2) the three Agekyan-Anosova pieces of the half disk hold 42.6 / 25.2 / 32.2% of our
samples (`masses-1-1-2-both-forms.png`, `figure_roles.py`); on the geometric sphere each is a third.
A mistake of mine in the first two versions of that figure, caught by Steve: for two of the three copies
I drew the twin assignment that lies in the upper half disk, which the script fills by the mirror with
bodies 1 and 2 exchanged, so blue and red-orange were swapped against the half disk. Now the copies use
the assignments inside the computed half (body 2 inside for A and B; ends 1 and 2 for C), in the order
of their pieces left to right, and the script prints each panel's share of mirrored points (0% for all).

**Handedness of the Agekyan-Anosova pieces (Steve asked whether the copies were reflected).** Checked
numerically for (1, 1, 2): of the three pieces of the half disk, the two outer ones map to their
standard copies as mirror images and the middle one with the same handedness. Neighbouring pieces are
mirror images of each other across the line they share (the half disk is tiled by reflections of D), so
no single flip of the half disk matches all three standard copies. The two pieces with the same end
bodies (heavy and light) are the left and right halves of one symmetric arch, (|x| + 1/2)² + y² ≤ 1:
when the two end bodies are equal half an arch covers everything, when they differ the whole arch is
needed. Figure `masses-1-1-2-unfolded.png` (`figure_unfolded.py`, no words): the half disk drawn
mirrored left to right, above the half arch (light, light ends) and the whole arch (heavy, light ends),
in the same left-to-right order; the script checks on 3,000 points that nothing is mirrored between top
and bottom, and that no point is taken from the uncomputed half. Earlier figures of the same thing:
`masses-1-1-2-both-forms.png`, `-plain.png` (three separate copies; pieces A and C mirrored against the top).
For masses all different there would be three whole arches, one per choice of the inside body.

**The standard figure per mass ratio (Steve's design, 2026-11-24)** (`figure_atlas.py`; `atlas-1-1-1.png`,
`atlas-1-1-2.png`). The whole disk cut into its six pieces (one pair farthest apart, the third body
nearer one of them): three pieces in the upper half, three in the lower. The Agekyan-Anosova copies that
are different are drawn above and below, each lined up with its piece, with letters and the small
drawing of where the masses are (heavier body larger): six for masses all different (three above, three
below), three for m1 = m2 (below), one for equal masses (below the lower middle piece, whose copy is not
a mirror image of it). Parts of the disk that were not computed are filled by the symmetries of the
masses with the bodies relabelled, and each pixel shows the nearest computed lattice point. The
equal-mass figure uses the uniform level 11 only (2.2 million wedge points), not the level-14 subdivision.
Steve preferred this three-in-a-row arrangement to the "arch" unfolding (`masses-1-1-2-unfolded.png`).

## Other mass ratios (started 2026-11-24)

Goal set by Steve: after the clean level-14 equal-mass map, list regions worth deep zooms (not run them),
then restart the process for other masses: (1, 1.1, 1.21) where earlier data exists, (1, 2, 4), and an
isosceles case such as (1, 1, 2) for its mirror symmetry.

**What changes.** The 60 degree wedge is a fundamental domain for equal masses only; unequal masses need
the whole disk (half of it when two masses are equal). `in_wedge` is equal-mass only. Every tuned number
(escape rule 0.1 / 5, stretch limit 1e10, end time 1000, tolerance 1e-12, chart thresholds, subdivision
0.1 / factor 4) was compared at equal masses only: NOT COMPARED at any other masses.

**Convention found in the earlier data** (`output/escape-maps/<ratio>/stage1/N512.jsonl`, which exist for
1-1.1-1.21, 1-1.5-2.25, 1-2-4, 1-5-25, 1-10-100): its masses are scaled to total 3 at energy -1 (the
stored starts have U = 1/9 with masses summing to 1, the same thing). So its (1, 1.1, 1.21) is the
engine's (3, 3.3, 3.63)/3.31. Same orbits up to a change of length and time scale; escape times differ
by that scale. Pixel (i, j) of its N = 512 grid is the engine's lattice point (9, 2i - 511, 2j - 511).

**Start map checked at unequal masses** (`experiments/old_maps_startcheck.jl`): 400 stored starts of
1-1.1-1.21 against `start_state` with the scaled masses: largest difference in any side length 6e-13.
With unscaled masses, or any other pixel convention tried, the difference is of order 1 to 70 (the check
can fail). Not yet checked at unequal masses: the run loop, the chart, the derivatives, the escape rule.

**The whole engine checked at (1, 1.1, 1.21) against the earlier map** (`experiments/compare_old_maps.jl`,
`compare_old_maps-1-1.1-1.21.txt`, runs in `runs/oldmaps-1-1.1-1.21.txt`): a hashed sample of 20,000 of
its 154,419 pixels, masses scaled to total 3, default settings. Both decide on 8,678 pixels: the same
body on all 8,678, a different body on none (body numbering old 0, 1, 2 = new 1, 2, 3, as at equal
masses). The new engine decides 8,987 (44.9%), the old cheap stage 8,835; 157 the old stage decided are
not decided by the new; 309 the new decides were not decided by the old cheap stage (its later stages
agree on 4, differ on 0, never ran 305). So the run loop, charts and escape rule give the same verdicts
at these masses. The tuned numbers themselves are still NOT COMPARED at these masses.

**The mirror symmetry as a test** (`experiments/mirror_check.jl`, `mirror_check-8.txt`). With m1 = m2
the start (u, -v) is the start (u, v) with bodies 1 and 2 swapped: same escape time, bodies swapped. It
can fail (separate runs, different rounding, different pair charts) but cannot catch an error that
respects the symmetry. Run at equal masses on all 34,181 wedge points up to level 8: 13,369 pairs both
escape, every one with the bodies swapped as required, none wrong; 19,922 both uncertain; 850 both
undecided; 40 pairs where one side escaped and the other was uncertain or undecided (at the edge of the
stretch limit). Largest difference in recorded escape time among the agreeing pairs: 0.156 (times are
recorded at step ends). Not run: the 120 degree rotations (cyclic relabellings), whose images are not
lattice points.

**Domains for other masses, in the engine** (`src/names.jl`: `in_lower_half`, `in_open_disk`,
`start_domain(masses)`; `refine(...; inside = ...)`; `all_cells` now looks left of the centre too).
Equal masses: the wedge; m1 = m2 only: the lower half v < 0; otherwise the whole disk without its centre.
Tests `test/fast/domains.jl` (16 checks; fast tier now 365): counts of the domains at level 6; the mirror
on the start map at (0.75, 0.75, 1.5) to 1e-13, and failing at (1, 2, 4) as it should; whole runs at
(0.75, 0.75, 1.5) whose mirror images escape with bodies 1 and 2 swapped; subdivision in the lower half.
Not done: deliberate-break checks of these tests; a driver script for a whole map at given masses.

**Goal for 2026-11-24, from Steve:** solid preliminary data on (1, 1, 2) and maybe other mass ratios, and
continue (1, 1, 1) by following structure as far as we can. Order: the equal-mass wedge with
strand-following; (1, 1, 2) subdivided from its level-10 base; first looks at (1, 2, 4) and
(1, 1.1, 1.21) (uniform level 9 on the whole disk); then equal-mass windows as deep as they go.

**Decided by Steve, 2026-11-24:** masses are scaled to total 3 for every ratio; (1, 1, 2), i.e.
(0.75, 0.75, 1.5), is the first new map, on the lower half disk, from a uniform level-10 base.
`experiments/masses.jl`: with `MASSES=1,1,2` in the environment the comparison scripts and the two map
drivers (`wedge_levels.jl`, `adaptive.jl`) use those masses, their domain, and tagged output names.

**The escape rule at (1, 1, 2)** (`escape_rule-1-1-2.txt`; all 6,361 level-6 starts of the lower half;
same 25 combinations and referee as at equal masses). Every combination: no wrong body, none turned
back. Ratio 0.1, margin 5 (in use): 6,015 called, 13 the referee never confirmed (equal masses: 5 of
1,917), largest later change of E* 0.104 of U_t (equal: 0.082). The rule's two numbers are now COMPARED
at these masses, with the same answer.

**Tolerance and end time at (1, 1, 2)** (`settings_compare-1-1-2.txt`, runs in `runs/settings-1-1-2/`;
the same 6,361 starts; no earlier high-precision truth exists at these masses, so "different body" is
against tolerance 1e-14). Tolerances 1e-10 to 1e-14: 4,072 / 4,073 / 4,067 / 4,065 / 4,063 escaped, no
different body at any, steps 7.9 / 10.1 / 13.0 / 17.1 / 22.8 million; one failed run at 1e-10. End times
250 / 500 / 1000 / 2000 / 4000: 3,970 / 4,031 / 4,067 / 4,089 / 4,097 escaped, no different body. So
tolerance 1e-12 and end time 1000 behave as at equal masses: COMPARED here too. At these masses double
decides 64% of the level-6 starts (equal masses: 39%).

**The stretch limit at (1, 1, 2)** (`stretch_limit-1-1-2.txt`, `stretch_limit-summary-1-1-2.txt`, now made
by the saved script `stretch_limit_summary.py`; double Vern9 against double-double Taylor on the same
6,361 starts). Called by both: 5,934. Same body on every start whose largest stretch is below 1e12
(4,519 starts); the smallest stretch with a different body is 1.8e12 (equal masses 6.3e11). With the
limit 1e10 in use double settles 4,067 (64%), none contradicted by double-double. One difference from
equal masses: 3 starts with stretch between 7e8 and 1e10 have the same body but call times more than 1
apart (equal masses: the first such is at 1.6e11). So 1e10 is COMPARED at these masses for the body;
escape times near the limit are less certain here.
Still NOT COMPARED at (1, 1, 2): the subdivision numbers (0.1, factor 4) and the chart thresholds.

**(1, 1, 2), uniform level 10 on the lower half disk** (`runs/masses-1-1-2/base.txt`, 1,646,023 starts,
30 minutes on 18 threads; picture `masses-1-1-2-level-10.png`, drawn by `picture_disk.py`). Decided 64.6%:
body 1 37.3%, body 2 25.5%, body 3 (the heavy one) 1.8%; not decided 35.4%.
Neighbour agreement against P = spacing x sideways stretch (`resolved-10-1-1-2.txt`; `resolved.py` now
takes any domain): at level 10, 97% agree for P < 0.01, 93% for 0.01-0.03, 83% for 0.03-0.1, 58% for
0.1-0.3, 16% for 0.3-1, 5% for 1-3. The same transition as at equal masses (92 / 84 / 70 / 46 / 10 /
2.5%), so P means the same thing here and "resolved = 0.1" carries over. Resolved share (decided, all
neighbours agree): 7.3 / 11.2 / 15.1 / 18.5 / 21.7% at levels 6-10, against 2.5 ... 7.6% at equal masses.
Still NOT COMPARED at these masses: the factor 4, and the chart thresholds.

**The escape rule at (1, 2, 4)** (`escape_rule-1-2-4.txt`; all 12,848 level-6 starts of the whole disk).
No combination names a wrong body. Ratio 0.1, margin 5: 12,287 called, 26 the referee never confirmed,
largest later change of E* 0.114 of U_t. One start, (6, 63, -6), next to the rim, is flagged "turned
back" by every combination with ratio 0.1 or more (body 1 called at t = 57.6; later its outward speed or
its pair's binding failed the test for a moment), and the referee then confirms the same body 1 at
t = 90. With ratio 0.05 it is not flagged. So: right body everywhere; one call in 12,287 that was early.
**Tolerance and end time at (1, 2, 4)** (`settings_compare-1-2-4.txt`, scored by the saved script
`settings_score.py`; 12,848 starts; reference = tolerance 1e-14): tolerances 1e-10 to 1e-14 give 9,363 /
9,360 / 9,348 / 9,334 / 9,330 escaped, no different body, steps 14.0 / 17.8 / 23.0 / 30.2 / 40.4 million;
end times 250 / 500 / 1000 / 2000 / 4000 give 9,117 / 9,273 / 9,348 / 9,392 / 9,414 escaped, no different
body. Tolerance 1e-12 and end time 1000 are COMPARED here too. Double decides 73% of the level-6 starts
at these masses (equal 39%, (1, 1, 2) 64%).

**The stretch limit at (1, 2, 4)** (`stretch_limit-1-2-4.txt`, `stretch_limit-summary-1-2-4.txt`; double
against double-double on the 12,848 starts). Called by both: 12,128. Same body on every start with
largest stretch below 1e12; the smallest stretch with a different body is 1.6e12; the smallest with the
same body but call times more than 1 apart is 9.4e10. With the limit 1e10 double settles 9,348 (73%),
none contradicted. So at (1, 2, 4) the escape rule, tolerance, end time and stretch limit are all
COMPARED, with the same values as at equal masses. NOT COMPARED there: subdivision numbers, chart thresholds.

**The rule on truth patches at (1, 1, 2), two of three patches** (`rule_at_masses.sh`,
`rule_at_masses-1-1-2.txt`, picture `follow-1-1-2-patch2.png` drawn by `compare_panels.py`; base 10 to 13
in one go; truth = the patch uniform at level 13). Patch 1 is one solid region (98% resolved, nothing to
split). Patch 2 (4,468 resolved points, 6.8% of the patch): cell by cell reaches 67.2% with 13,485 new
points, following 85.3% with 17,217; no truth point inside a coloured cell has another verdict. The
picture shows many strands one to three points wide in the truth that neither run draws as lines, and
the unrefined level-10 blocks are 8 points wide at this depth: the same thin-strand limit as at the
equal-mass ring centre.
Patch 3, finished after the restart (19,560 resolved points, 29.6% of the patch): cell by cell 93.4% with
32,675 new points, following 99.0% with 34,697. Over the two informative patches following reaches
23,180 of 24,028 (96.5%) against 21,278 (88.6%), for 12% more points. So following helps at these
masses as at equal masses; the factor 4 itself was not varied here.

**2026-11-24, 11:47: Windows Update restarted the machine** (system log: planned restart by
MoUsoCoreWorker, then a second by TrustedInstaller at 11:50). No results file was damaged (every line of
every level file has its 21 fields); all runs were restarted and resume from their files. Runs are now
capped at 18 threads in total. For an overnight run, updates should be paused (Steve's setting).

**Strand-following made cheap** (`adaptive.jl`). After the first few rounds, following crawls along
strands a few cells per round (level 12 of the wedge: 68,193, 14,695, 4,134, 1,681, ... then 5 or 6
points per round for many rounds), and each round re-read the level's whole results file: 16 s per
round, 16 minutes spent on level 12's tail before the restart. Now the level's points are kept in
memory and follow-up rounds go to a small file `level-<L>-follow.txt`, appended to `level-<L>.txt` when
the level is done. Checked on the ring-centre patch, base 11 to 16: the same cells split at every level
as before (split files identical), the same 201,260 points, none recomputed.

**Escape rule, tolerance and end time at (1, 1.1, 1.21)** (`escape_rule-1-1.1-1.21.txt`,
`settings_compare-1-1.1-1.21.txt`; 12,848 level-6 starts of the whole disk). Escape rule: ratio 0.1,
margin 5 calls 11,728, no wrong body, none turned back, largest later change of E* 0.095 of U_t.
Tolerances 1e-10 to 1e-14: 5,750 / 5,741 / 5,739 / 5,732 / 5,729 escaped, no different body; end times
250 to 4000: 5,575 / 5,693 / 5,739 / 5,762 / 5,771, no different body. COMPARED, same values as at equal
masses. Double decides 45% of the level-6 starts here (equal 39%, (1, 1, 2) 64%, (1, 2, 4) 73%).
**The stretch limit at (1, 1.1, 1.21)** (`stretch_limit-summary-1-1.1-1.21.txt`; 12,848 starts). With the
limit 1e10 double settles 5,739 (45%), none contradicted by double-double. But the margin is thinner
than at the other ratios: the smallest stretch with a different body is 9.9e10 (equal masses 6.3e11,
(1, 1, 2) 1.8e12, (1, 2, 4) 1.6e12), and with a limit of 1e12 three settled starts would be wrong. So
1e10 is COMPARED and holds here, with a factor 10 to spare instead of 60 or more.

**(1, 1, 2), uniform level 11 on the lower half disk** (same file `runs/masses-1-1-2/base.txt`, now
6,586,315 starts; 4,940,292 new in 103 minutes on 16 threads; picture `masses-1-1-2-level-11.png`, 4095 x
2047). Decided 64.6% (body 1 37.3%, body 2 25.5%, body 3 1.8%), the same shares as at level 10.
Resolved (decided, all neighbours agree) 24.5% of points at level 11 (21.7% at level 10; `resolved-11-1-1-2.txt`).

**Added by Steve, 2026-11-24: masses 1:2:2** (one light, two heavy), to set beside 1:1:2. Run as (2, 2, 1),
i.e. bodies 1 and 2 the heavy pair and body 3 the light one, because the half-disk symmetry in the
engine needs the equal bodies to be 1 and 2; tag `-2-2-1`. Its checks of the tuned numbers and a uniform
level 10 on the lower half disk were started the same afternoon.

**Colours, decided by Steve, 2026-11-24:** by mass rank, the same for every ratio: the lightest body blue
(#2a78d6), the middle one red-orange (#eb6834), the heaviest green (#1baf7a); not decided #141414. Confirmed
by Steve: tied bodies get different colours, and every picture uses the same three colours; bodies of
equal mass take neighbouring colours in body order, so the picture still shows which of them escapes. `palette.for_masses`; used by `picture_disk.py` (masses
read from the runner file's settings line), `figure_atlas.py`, `picture_adaptive.py`. With bodies in
increasing mass order ((1, 1, 1), (1, 1, 2), (1, 2, 4), (1, 1.1, 1.21)) nothing changes; for (2, 2, 1)
the light body 3 is blue and the heavy bodies 1 and 2 red-orange and green. Not yet converted:
`picture_window.py`, `compare_panels.py`, `picture_anosova_masses.py`, `figure_roles.py`, `figure_unfolded.py`.

**Escape rule, tolerance and end time at (2, 2, 1)** (`escape_rule-2-2-1.txt`, `settings_compare-2-2-1.txt`;
6,361 level-6 starts of the lower half). Ratio 0.1, margin 5: 6,004 called, no wrong body, none turned
back, largest later change of E* 0.109 of U_t. Tolerances 1e-10 to 1e-14: 4,010 / 3,995 / 3,992 / 3,995 /
3,983 escaped, no different body; end times 250 to 4000: 3,898 / 3,966 / 3,992 / 4,009 / 4,019, no
different body. COMPARED, same values. Double decides 63% of the level-6 starts (at (1, 1, 2): 64%).
Stretch limit at (2, 2, 1): running when this was written.
Figure layout change asked by Steve: the Agekyan-Anosova copies in `figure_atlas.py` are now as large as
fit three in a row, almost touching.

**(1, 2, 4) and (1, 1.1, 1.21), uniform level 9 on the whole disk** (`runs/masses-1-2-4/base.txt`,
`runs/masses-1-1.1-1.21/base.txt`, 823,468 starts each, 15 and 27 minutes on 16 threads; pictures
`masses-*-level-9.png`, figures `atlas-1-2-4.png`, `atlas-1-1.1-1.21.png` with six Agekyan-Anosova copies).

| masses | decided | lightest escapes | middle | heaviest | resolved (decided, neighbours agree) at level 9 |
|---|---|---|---|---|---|
| (1, 2, 4) | 72.7% | 59.9% | 12.2% | 0.6% | 25.3% |
| (1, 1.1, 1.21) | 44.7% | 22.5% | 15.4% | 6.8% | 6.9% |
| (1, 1, 2), for comparison | 64.6% | 37.3% and 25.5% (the two light bodies) | | 1.8% | 18.5% (24.5% at level 11) |
| (1, 1, 1), for comparison | 39.2% | | | | 5.7% (9.4% at level 11) |

**(2, 2, 1) (masses 1:2:2), uniform level 10 on the lower half disk** (`runs/masses-2-2-1/base.txt`,
1,646,023 starts, 40 minutes on 16 threads; `masses-2-2-1-level-10.png`, `atlas-2-2-1.png`, rank colours).
Decided 62.4%: the light body escapes on 54.7% of starts, the two heavy ones on 4.1% and 3.5%; not
decided 37.6%. Resolved 22.0% at level 10. Beside (1, 1, 2) at level 10: decided 64.6%, the two light
bodies 37.3% and 25.5%, the heavy one 1.8%, resolved 21.7%. So with one light body it takes nearly all
the escapes (94% of the decided), where with two light bodies they share them 59 to 41.

**The first deep window at other masses: (1, 1, 2), tiles F7 + F8, level 11 to 15** (`adaptive-1-1-2-F7F8/`,
pictures `window-1-1-2-F7F8.png` 4096 x 8192, `-half.png`, `-crop.png`; following on, factor 4; 76 minutes
on 16 threads). New points 123,874 / 316,265 / 829,253 / 2,140,617 at levels 12-15 (3.41 million; growth
2.55, 2.62, 2.58 per level, against the 2.4 assumed from equal masses; my estimate had been 2.5 million).
Following added 9,162 / 10,742 / 18,554 / 30,830 points in 22 / 16 / 17 / 14 rounds. Coloured cells
5,803 / 9,663 / 39,440 / 161,120 / 597,550 at levels 11-15: 11.9% of the window's area (4.4% at the base).
Coloured cells checked at their centres at these masses (`cell_check.jl` now takes MASSES): 2,000 at each
of levels 12-15; 3 centres fall outside the domain; the other 7,997 all escape with the cell's body.

**What the (1, 1, 2) zoom missed, measured** (Steve: lots of thin structure, but lots missed, and noisy
with the big blocks). A patch of 32 x 32 base cells inside it (level-11 a -687 to -655, b -1777 to
-1745) computed uniformly at level 15 as truth (263,169 points, `runs/truth-1-1-2/zoom-patch.txt`;
resolved points about 46,300, thin-strand points 6,184), against one-go runs base 11 to 15 with following
(`adaptive-zoomtest-*`; picture `zoom-1-1-2-vs-truth.png`):

| run | thick structure reached | thin strands reached | share of the patch's points known |
|---|---|---|---|
| the zoom (factor 4) | 98.3% | 67.6% | 30.1% |
| factor 16 | 99.0% | 78.0% | 36.1% |
| factor 64 | 99.4% | 84.1% | 45.5% |
| uniform base 13, then factor 4 | 99.1% | 78.0% | 36.2% |
| uniform base 13, then factor 16 | 99.6% | 88.9% | 45.4% |
| uniform base 14, then factor 4 | 99.3% | 85.2% | 49.9% |

No truth point inside a coloured cell has another verdict in any of them. So here thick structure is
essentially complete; the misses are thin strands, a third of them at factor 4. A looser cut-off and a
finer base recover the same amount for the same cost (20% more points for 10 points of thin strands);
factor 64 takes half again as many points as factor 4 and still misses 16%.
Combining them is better than pushing either: a uniform base two levels finer with factor 16 reaches 89%
of the thin strands for the same points as factor 64 alone (84%), and its unrefined blocks are a quarter
the size. In the truth picture the "sea" between the bands is itself a fine striation one point wide,
parallel to the bands; blocks cannot show that, only computing can.
The big blocks: 66% of the window's base cells were never split and show as 16-point blocks; the dimmed
style (`picture_window.py` now writes `window-<name>-dim.png`) darkens them.

**Labels in the engine, as an option (Steve, 2026-11-24: "build and test").** `src/labels.jl`: syzygies
(a change of sign of the triangle's area between step ends; the middle body at the later step end) and
the bound-pair label made of them (runs of at least 4 syzygies alternating between two bodies, with
their counts, then the escaper: `13x11,23x25,13x9,>2`). LIMIT kept from the experiment: only step ends
are looked at. `decide(...; label = true)` adds `syzygies` and `label`; `a_pair`, `e_pair` (the pair left
behind) are now always in the result. `run_many(...; extras = true)` writes four more fields per line
(`syzygies label a_pair e_pair`), says so in the settings line, and a file is made with or without them;
readers accept both (`EXTRAS=1` for `adaptive.jl`, `uniform_patch.jl`, `zoom_tiles.sh`). What it tells:
which pair was bound, in what order, for how many swings: it separates structures of the same colour
(the rings differ only in their middle count) and ties the points of a thin strand together.
Tests `test/fast/labels.jl` (31 checks; fast tier now 404): middle body and area on constructed
triangles; recording; tokens on constructed sequences; 7 starts of the rings window reproduce the
outcome, body, syzygy count and label the experiment saved; the run is identical with labels off (time,
steps, stretch, energy); the mirror start has the label with bodies 1 and 2 exchanged; the runner's
file with extras (25 fields, read back, refuses to mix with a plain file).
Cost (`experiments/speed_labels.jl`, 2,110 level-6 starts, one thread, three rounds off and on in turn):
ratio on / off 1.022, 1.027, 0.984; the same 6,272,794 steps. Not measurable. Size: a label is typically
10 to 30 characters on a 240-character line. Not saved: the full syzygy sequence (over 1,000 per
long-lived run). Not done: deliberate-break checks of these tests; labels at unequal masses.

**Zoom designs scored on one of the night's tiles, before the night** (Steve: "absolutely run that test").
Truth: the 32 x 32 level-11 cells at (1072, -336) in the middle of tile I3, every point at level 16
(1,050,625 points, `runs/truth-I3/patch.txt`; decided 54.5%, resolved 406,814, thin-strand points about
24,200). Designs: base (the wedge's level 11, or a uniform finer one) and factor, one go to 16 with
following (`zoom_design.sh`, `zoom_design-I3.txt`, picture `zoom-design-I3.png`; every design's points are
truth points, so nothing was recomputed and each is scored on the points it asked for, `used_points.py`):

| base | factor | points computed (base + asked) | thick structure | thin strands |
|---|---|---|---|---|
| 11 | 4 | 59,308 | 98.3% | 26.8% |
| 11 | 16 | 91,070 | 99.0% | 42.0% |
| 13 | 4 | 103,574 | 99.4% | 40.1% |
| 13 | 16 | 162,087 | 99.8% | 60.3% |
| 14 | 4 | 160,063 | 99.5% | 50.6% |
| 14 | 16 | 246,620 | 100.0% | 77.1% |
| 14 | 64 | 279,140 | 100.0% | 80.2% |

Thin strands are much harder here than on the (1, 1, 2) patch (where base target-2 with factor 16 gave
89%): the plain design finds a quarter of them. Base and factor each add, and together add most; factor
64 over 16 adds 3 points for 13% more work. The night's design (base 14, factor 16) computes 23.5% of the
uniform count for 77% of the thin strands; a tile is 16 such patches, so about 4 million points if the
patch is typical of it.

**The night of 2026-11-24 to 25, as agreed with Steve.** Equal-mass tiles I3, D4, F6, D3, M6 (`zoom_tiles.sh`,
`adaptive-zoomx-<tile>/`): uniform level-14 base over the tile, one go to level 16, factor 16,
strand-following, labels on (EXTRAS=1, so nothing is reused from earlier runs). Estimated from the I3
patch at about 4 million points a tile. Steve's aim for a zoom: resolve crisply the structures we know
about, and still see in the background that there is more to come; dimmed style, finer base.
No level-17 "showcase" tile yet: only worth it once the level-16 renders show which tile is good (Steve).
After the tiles, to keep the cores busy until about 14:00: uniform maps brought up in resolution, in
this order, without labels (they extend files that have none): (2, 2, 1) to level 11; (1, 2, 4) and
(1, 1.1, 1.21) to level 10; then (1, 2, 4) and (1, 1.1, 1.21) to level 11 as far as time allows
(about 4.9, 2.5, 2.5, 9.9, 9.9 million new starts).

**A stray run halved the evening's speed (my mistake).** At 18:20 I stopped a placeholder run of
`zoom_tiles.sh` (tiles I3, D4, F6 without labels) to free the cores for the I3 test. Only the outer
shell stopped; the script and its Julia kept going: it laid the level-14 base of I3 (done 19:02), ran
level 15 and was in level 16 when found at 20:55, at about half the cores throughout, and had moved on
toward D4 when its Julia was killed. Effect: the I3 truth patch took 45 minutes and the labelled I3 base
72 minutes (4.1 ms per start) where about 26 were expected; thread time per step 19 to 23 microseconds
against 10.9 that afternoon. It was not the labels (one-thread test: no cost). Found by listing
processes by CPU time; the whole tree was killed and only the labelled queue left running. Its files
(`adaptive-zoom-I3/`, no labels: base and level 15 complete, level 16 a fragment) are kept; the base
there is the same points as `adaptive-zoomx-I3/base.txt` without labels.
Tile I3's uniform level 14 (`zoomx-I3-base-14.png`): 48.9% decided; 322 label shapes; commonest 13,>2
(26.0% of decided), 13,23,>1 (19.7%), 13,23,13,>2 (18.3%), 13,23,12,>3 (9.7%).

**Zoom tiles chosen by Steve at other masses, 2026-11-24** (from `sheet-masses-*.png`; windows in level-11
coordinates, each 256 x 256 cells, twice the width of an equal-mass tile):
1:2:2, run as (2, 2, 1): F3 (a -766 to -510, b -770 to -514) and M4 (1026 to 1282, -1026 to -770);
(1, 1.1, 1.21): M6 (1028 to 1284, 508 to 764) and L12 (772 to 1028, -1028 to -772).
Queued behind the equal-mass tiles (`night_queue.sh`): each from a uniform level-13 base over the tile,
one go to level 15, factor 16, following, labels (the same design one level shallower, so the same
picture size, 4096 points across, as an equal-mass tile at 16); then the uniform upgrades as before.
The design is NOT COMPARED at these masses (only at equal masses, and on one (1, 1, 2) patch).

**The machine runs at about 40% of its daytime rate since about 18:00 on 2026-11-24, and it is not our code.**
Thread time per step 22 microseconds against 10 to 11 in the afternoon, after the stray run was gone.
Not the labels: through the threaded runner, labels off and on give the same time and steps
(`speed_labels_threads.jl`). Windows reports every core at about a third of nominal performance; no
firmware-limit events were logged that evening; the power plan was changed from Balanced to High
performance with Steve's permission (to undo: `powercfg /setactive 381b4222-f694-41f0-9685-ff5bb260df2e`)
and it made no difference. Probe (`throttle_probe.jl`: the 2,110 level-6 starts through the runner, over
and over): after a 3 minute rest 16 threads start at 33,700 starts a minute and fall to 17,400 within 4
minutes; sustained on 8 / 12 / 16 threads: 16,400 / 17,000 / 17,400. So the sustained rate is a fixed
budget whatever the thread count: heat or a power limit. The afternoon's sustained rate was about 44,000.
Cause not known (cannot read temperatures or fans from here): a warmer room in the evening, a cooler
that is underperforming (the machine is an iBUYPOWER desktop), or a firmware limit after hours.
Consequence: about 1 million starts an hour, so about 16 million by 14:00 instead of 40.
Queue as re-agreed (`night_queue.sh`, log `runs/night-queue.log`): tile I3; then 1:2:2 tile F3;
(1, 1.1, 1.21) tile M6; equal-mass D4; then F6, 1:2:2 M4, (1, 1.1, 1.21) L12, D3, M6; then the uniform upgrades.

**Are the cross-hatch and hyperbola patterns in the zooms real?** (Steve's question; `moire-check-I3.png`.)
The level-16 truth patch in I3, sampled on every 4th point (level 14) at two offsets half a level-14
pixel apart: the thick orange arcs do not move; 39% of the pixels differ between the two samplings, and
what is a family of clean thin green lines at level 16 becomes dashes and beat patterns at level 14. So
the strands are real and the shapes are aliasing: each pixel is one exact start, not an average over its
area, so structure finer than a pixel shows as beats, not as grey. Done the same evening at Steve's request: a fourth picture style, `window-<name>-stretch.png`
(`picture_window.py`): each decided point's brightness comes from its own P = grid spacing of its level x
its sideways stretch: full colour for P at most 0.1, falling evenly in log P to 0.22 at P of 1 or more
(the ends are where measured neighbour agreement is mostly kept, 70 to 92%, and mostly lost, 2.5 to 10%;
the curve between is a visual choice); verified cells at full brightness. On tile I3 at level 15: 48.6% of
decided pixels at full colour, 36.7% dark. The speckle of the chaotic sea goes dark, resolved strands
stay, and the beat patterns fade where the strands are thinner than the grid
(`window-zoomx-I3-stretch-compare.png`). Unlike the level-dimmed style it needs no neighbours and no
knowledge of where the rule refined.

**The stretch colouring, settled for now, and the whole equal-mass map in it** (Steve: "I like it, it pulls
out the structure"; "a tad gentler"; the curve to be tuned interactively later, in a web viewer). The
curve is in one place, `palette.stretch_brightness`: full colour for P up to 0.1, falling evenly in log P
to 0.32 at P of 2 and beyond (first try 0.22 at 1). `picture_adaptive.py ... stretch` and
`picture_window.py` use it. Whole wedge at level 14: `adaptive-wedge14f-stretch.png` (16384 x 14200),
`-stretch-8000.png`; on the Agekyan-Anosova domain `anosova-D-stretch.png` (3001 x 5197; the wedge picture
averaged down by two before projecting, so the projection adds no sampling patterns of its own).

**A web demo of the equal-mass data (Steve's aim, 2026-11-24): as small a file as will still show the
striped regions.** What compresses: the resolved structure. What does not: the sea, which is noise, so
size is mostly the choice of how much sea to keep. Decided with Steve: compress the sea (merge the
unresolved into one value). Plan: only the wedge is shipped (the page unfolds it by the symmetries);
per sample the body (2 bits) and a bucket of P (3 bits), so the page does the colouring and can expose
the brightness curve; an image pyramid of small indexed tiles, zoom z = lattice level z (nested
lattices, so each coarser zoom is every other sample), with the zoom tiles as deeper levels where they
exist. `web_tiles.py` writes the tiles two ways (sea kept, sea merged) and their sizes to
`output/escape-engine/web/<name>/sizes.txt`. A later idea, not started: store the strips' boundaries as
curves. Delivery: a zip sent to Steve, or a private published page (data files under 15 MB each).

## KNOWN GAP, ACCEPTED FOR NOW: the escape test ignores error in the computed energy

Accepted by Steve on 2026-11-24, on the condition that it is documented here.

**What the escape test does.** A body is called escaped when its corrected energy E* (energy relative to
the other two as a point, plus the averaged correction for the pair's elongation) clears zero by a margin
measured in units of the tidal energy.

**The gap.** That margin covers the error of the *approximation* (the terms left out of the correction).
It does not cover the error of the *computation*: the E* we evaluate comes from a computed orbit, and on a
strongly stretching orbit the computed state, and so E*, can be off by more than the margin. The test
compares a number with zero without knowing how uncertain the number is.

**What it puts at risk.** A start could be reported as a definite escape of a particular body when the
true orbit does something else. So, while this gap is open, **"a definite answer is never wrong" is a
goal, not a guarantee**, for starts where the computed energy is uncertain by an amount comparable with
its distance from zero.

**What limits the damage in practice.** Starts whose stretch is too large for the number type are already
to be reported as uncertain and rerun with more digits, which removes the worst cases. Not measured: how
many wrong definite answers, if any, remain after that.

**What would close it.** Require the energy to clear zero by more than its own uncertainty as well:
|E*| ≥ c · |∇E*| · δ, where ∇E* is the derivative of E* with respect to the start (available from the
derivatives a run carries) and δ is the error in the start that the number type's rounding is equivalent
to. The constant c would be set from measurements on a held-out sample.

**Where to see it.** Third review, in `escape-engine-audit.md`; the draft per-start program in
`escape-engine.md`.

## Open

- The Taylor package at order 28 grinds to a halt on the plain equations at a close approach of 1.5e-7
  (start (6, 20, -18), time 5.3585); order 20 gets through, and regularized it is fine. A run that stops
  making progress is only caught by the step limit.
- One run in double took 260,000 steps where its neighbours took about 10,000 (Vern9, tolerance 1e-14,
  the start with end time 696). Unexplained.
- Library integrators count the derivative parts when judging a step; whether that is what we want for
  stretch has not been discussed.
- Whether double-double runs need to carry derivatives.

## What is established, and what is not

Established: the formulas (derived independently three times); that Julia is the right language; on one
line of 2,049 starts, with experimental code, that stretch predicts where double precision holds and where
neighbours agree, and that the energy test with its correction predicts the final energy closely.

Not established: any of that away from one line; the thresholds; anything about the later parts.

## How we work from here

- Build small pieces. Tests decide, not prose.
- No more review rounds on documents. A reviewer is used when a design choice could make an answer wrong.
- This page is kept current. The long documents are not extended.

### 2026-11-25 ~02:00: machine at a quarter of its clock speed; overnight queue stopped (Steve's decision)

- Measured 01:47: tile I3 (level 16 pass) at 11,500 starts/min (daytime 44,000; evening 17,400). How much of the
  drop from 17,400 is harder level-16 starts and how much the machine: NOT COMPARED.
- Windows counter "% Processor Performance": 22-26% on every core at 96% load (about 0.9 GHz of 3.6). No daytime
  reading of this counter exists to compare with. Our julia run used 14.7 cores, nothing else significant; 7.7 GB free.
- Cause unknown: temperature not readable (access denied); the only firmware speed-limit events in the System log
  are at each boot (11:00 on the 22nd, 23rd, 24th). Suspect: cooler (fan/pump/dust) or a power limit. For Steve to check.
- Decision (Steve): finish tile I3, then stop; leave the machine idle. The queue behind I3 (221-F3, 1121-M6, D4, F6,
  221-M4, 1121-L12, D3, M6, uniform upgrades) did NOT run. night_queue.sh survived TaskStop again and was killed by tree.
- Planned after I3: idle check of the clock speed (recovers when idle = heat; stays clamped = power/firmware setting).
- Web: equal-wedge-level13.zip made (zooms 8-13 sea-merged, 216 tiles, 3.26 MB; zoom 13 alone 2.12 MB).

### 2026-11-25 02:23: tile I3 finished (equal masses, base 14 -> 16, factor 16, following, labels)

- 5,039,007 starts with labels (1,050,625 base; 1,075,624 at level 15, 50,840 of them from 73 rounds of following;
  2,912,758 at level 16, 70,116 from 34 rounds). 59.0% decided. A uniform level 16 of the tile would be 16.8 million.
- Cost: level 15 ran at 3.48 ms per start (16 threads, evening speed); level 16 at 5.05 ms per start with the machine
  clamped. Whole level-16 pass 14,140 s.
- Picture: 24.7% of the tile's area in finished coloured cells; of decided pixels 55.0% at full colour, 31.9% at the dark end.
- Coloured cells checked at fresh centres: level 15 2000/2000 same body, level 16 2000/2000 same body.
- Labels: 371 shapes. Commonest (share of decided): 13,23,13,>2 36.4%; 13,23,12,>3 18.0%; 13,>2 10.3%; 13,23,>1 10.2%;
  13,12,>3 10.1%; 13,23,13,23,>1 2.8%; 13,23,13,12,>3 1.5%; 13,12,23,>1 1.4%.
- Machine: about a minute after the run ended the clock counter read 88-93% (22-26% under full load): the clamp is
  load-dependent, so heat or a power limit, not a fixed setting.
- Pictures: pictures/window-zoomx-I3-stretch.png (4096 px), -stretch-half.png, -dim.png, -dim-half.png.
- 02:34, ten minutes after the run, one core busy: clock counter 123-125%. Idle check done: the machine recovers fully without the load.
- Web tile formats measured (equal-mass map, bytes summed over tiles): lossless WebP is about 72% of PNG at level 14
  (sea-merged 4.08 vs 5.71 MB). The "clean" variant (isolated non-sea samples folded into the sea) saves little at
  the fine levels (level 14: 5.48 vs 5.71 MB PNG). Per-level WebP figures for 12 and 13: see web/equal-wedge/sizes.txt and the tile folders.

### 2026-11-25 12:36: the machine is clamped at midday too, from a cold start, and worse than last night

- What the logs say about the night: no crash. The only shutdown is an ordinary power-off from the Start menu under
  Steve's account at 09:06 on the 25th (machine idle since 02:38; off until 12:28). No unexpected-shutdown, thermal
  or out-of-memory events.
- Probe (`throttle_probe.jl`, 16 threads, started 8 minutes after a boot that followed 3.4 hours switched off;
  every round in `output/escape-engine/experiments/throttle-probe-2026-11-25-midday.txt`): round 1 already at
  13,560 starts a minute (cold start last night 33,700; yesterday afternoon sustained about 44,000); 8,300 to 12,000
  from 2 to 12 minutes; then falling to 3,000 at 15 minutes, when the probe was stopped (64 of 110 rounds).
- Logger (`machine_watch.ps1`, new; `runs/machine-watch-probe-2026-11-25-midday.csv`, every 5 s): clock counter
  "% Processor Performance" 84 before the load, 27 in the first minute, 19 to 27 for 12 minutes, 10 at the end,
  with 15 cores' worth of julia throughout. Back to 94-113 within 15 seconds of the load stopping.
- So it is not the time of day and not the room in the evening, and it has got worse since last night.
- Columns that told us nothing: "% Performance Limit" (95 throughout, loaded or idle), "Processor Frequency" (3420
  throughout), zone TZ00 (27.9 C throughout: not a processor sensor). The processor's own temperature is still NOT
  READ (needs administrator rights or the BIOS screen).
- Reading (mine, not confirmed): clamped within seconds from cold, worse the longer the load lasts, recovering in
  seconds: what a processor does when its cooler is not carrying heat away (pump or fan stopped, cooler loose). A
  power limit would give a steady rate, not a falling one. To confirm: the processor temperature and the pump/fan
  speeds in the BIOS, or a look inside the case.
- No long runs until this is settled.

### 2026-11-30: high-resolution export of the maps at every mass ratio (no new computation)

- Asked by Steve: the whole disk and one Agekyan-Anosova domain per mass ratio, at full resolution, to a Desktop folder
  (`C:\Users\strettel\Desktop\escape-pictures`, with a README). Machine still clamped (cooling not dealt with), so
  nothing was computed; the pictures only redraw the existing uniform runs.
- `experiments/export_disk.py`: one pixel per lattice point of the run's level, the uncomputed part filled by the mass
  symmetries (the relabelling of `figure_atlas.py`), enlarged by a whole factor to about 4100 px. Checks printed per
  run: no disk point without data; a computed point maps to itself within 2e-11 spacings; m1 = m2 mirror maps lattice
  to lattice within 3e-10. Equal masses: the 120-degree rotations do not keep the square lattice, so outside the wedge
  a pixel shows the nearest computed point, up to 0.71 spacing away (as in `atlas-1-1-1.png`). Shares match the
  brief (decided 39.2 / 64.6 / 62.4 / 72.7 / 44.7% for 1-1-1, 1-1-2, 2-2-1, 1-2-4, 1-1.1-1.21).
- `experiments/export_anosova.py`: roles chosen by Steve: heaviest at (-1/2, 0), middle at (1/2, 0), lightest over D;
  ties by body order. Pixels per unit of D for one lattice spacing per pixel (measured from the map's stretch, `measure`
  option), on 50 / 90 / 99% of D: 1-1-1 3040 / 4065 / 4568; 1-1-2 2676 / 3505 / 3991; 2-2-1 1315 / 1643 / 1787;
  1-2-4 581 / 710 / 778; 1-1.1-1.21 734 / 968 / 1085. The stretch is mild (factor 1.5 from median to 99%). All
  exported at K = 8200 (4101 x 7102 px), nearest computed point per pixel, no pixel without data.
