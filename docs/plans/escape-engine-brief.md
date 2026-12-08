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

### 2026-12-05 08:17: probe after ten days: the machine still slows under load, less than on 2026-11-25

- State found: `main` pulled (escape engine merged); all data of the brief present under `output/` (about 30 GB); the
  machine booted at 08:12 and nothing was running.
- Probe (`throttle_probe.jl`, 16 threads, 20 rounds, started 5 minutes after the boot;
  `output/escape-engine/experiments/throttle-probe-2026-12-05.txt`): round 1 at 25,300 starts a minute, falling
  steadily to 19,500 at round 20 (113 s of load), still falling when it ended.
- Logger (`runs/machine-watch-probe-2026-12-05.csv`): clock counter 100 idle, 78 in the first seconds of load, 56
  after two minutes and still falling; 14.8 cores' worth of julia.
- Against the record: healthy afternoon of 2026-11-24 about 44,000 sustained; evening of the 24th 33,700 falling to
  17,400; midday of the 25th 13,560 falling to 3,000 (clock 27, then 10). So better than the 25th, not healthy.
- NOT MEASURED: the sustained rate (two minutes is too short; the 25th took 12 to 15 minutes to reach its worst);
  the processor temperature; whether anything was done to the cooler since the 25th.

### 2026-12-05: the stretch colouring on a white ground (Steve's idea, for the paper's figures; no new computation)

- Steve: no new data for now (machine); the work is figures for the paper. To try: the equal-mass Agekyan-Anosova
  domain with the undecided tending to white instead of black.
- `picture_adaptive.py ... stretch` with `PICTURE_GROUND=white`: not decided is white; a decided point fades toward
  white by the same curve as it faded toward black (`palette.stretch_brightness`, unchanged: full colour to P = 0.1,
  32% colour at P = 2 and beyond). Writes `adaptive-<name>-stretch-white.png`; the black pictures are untouched.
- `picture_anosova.py <wedge picture> <K> <name> half`: the averaging down by two before projecting (done by hand
  on 2026-11-24) is now the fourth argument.
- Made: `adaptive-wedge14f-stretch-white.png` (16384 x 14200), `anosova-D-stretch-white.png` (K = 6000, 3001 x 5197).
- Seen in the picture (mine): the resolved bands and strands stand out as on black; the sea is a pale speckle with
  a faint tint of the locally commonest body; the outline of D is lost where the sea meets the white outside (the
  arc), so a figure needs a drawn outline. Not tried: other fade floors; a ground other than pure white.

### 2026-12-05: how much data there is, and the equal-mass map's data cut down for sending

- Counted: 28.5 GB under `output/` (21.7 GB in `output/escape-engine/runs`, 5.35 GB in `output/escape-strips`); 93.7
  million result lines in the run subfolders plus 2.3 million in the top-level run files and 2.5 million in the
  labelled windows. The maps themselves are 35.7 million lines; much of the rest is copies (superseded wedge runs
  24.3 million, the seven I3 design runs 23.4 million). Distinct starts: about 40 million, estimated, not deduplicated.
- The equal-mass level-14 picture reads 3.96 GB of text (17,382,331 starts). `export_picture_data.sh` keeps six of
  the 21 fields (L a b outcome body sideways): 760 MB of text, 244 MB zipped
  (`output/escape-engine/export/equal-wedge14f-picture-data.zip`). Full lines only compress 2.3 times.
- The chat carries files up to 30 MiB. Second stage of the script: `sideways` rounded to 4 significant digits, five
  self-contained zips, 111 MiB together (`export/equal-wedge14f-parts/`); sent to Steve. Line counts equal the originals.
- `draw_from_export.py` (stands alone: numpy and pillow only) draws the wedge and the Agekyan-Anosova picture from
  the five zips. Round trip checked here against the morning's white pictures made from the full files: wedge
  41,613 of 232.7 million pixels differ, Anosova 3,381 of 15.6 million (0.02%), every difference 1 step of 255 (the
  4-digit rounding). Pictures in `output/escape-engine/export/roundtrip/`. Black ground: not run through this script.

### 2026-12-05: getting ready for the whole hemisphere at every ratio, white ground, one orientation (proofs only)

- Asked by Steve: the whole hemisphere for each computed ratio at the best resolution, the sea white as in the
  equal-mass picture of this morning, colours by mass rank, and every picture turned so that the same
  Agekyan-Anosova piece, with the same colours at its ends, is in the same place.
- Roles used (Steve's of 2026-11-30): heaviest at (-1/2, 0) (green), middle at (1/2, 0) (red-orange), lightest inside
  (blue), ties by body order. For equal masses this is this morning's picture with blue and green exchanged.
- Found: the engine's disk has the collision of bodies 1 and 2 at the left of the rim. Bodies are numbered light to
  heavy except at (2, 2, 1), so the computed disks are not turned alike by rank.
- `experiments/picture_hemisphere.py` (proof renderer, uniform data only): the disk built on the pair (heaviest,
  middle), mirrored and turned so that pair's collision is at the top of the rim and the piece hangs below the
  centre with the handedness of D as drawn (for equal masses the sector from -90 to -30 degrees). Each pixel: 2 x 2
  samples averaged, each the nearest computed lattice point after the mass symmetries (as `export_disk.py`).
  CHECKED: no sample without data at any ratio; shares of the disk as in the brief (not decided 60.8 / 35.4 / 37.6 /
  27.3 / 55.3% for 1-1-1, 1-1-2, 2-2-1, 1-2-4, 1-1.1-1.21).
- Found: on the mass-weighted sphere the piece is not the same shape or place from ratio to ratio (the equilateral
  triangle is at the centre only for equal masses). Measured: the piece is 16.67 / 15.33 / 12.59 / 11.65 / 8.86% of
  the disk (1-1-1, 1-1.1-1.21, 1-1-2, 2-2-1, 1-2-4); on the rim it runs from -90 to -30, -87 to -30, -70 to -20,
  -90 to -42, -75 to -34 degrees. With the option `geometric` (the disk of the geometric sphere: triangles by shape
  alone) it is the sector -90 to -30 at every ratio, exactly; the data lattice is then uneven over the picture (not
  measured how uneven; shares of the picture change, e.g. 1-2-4 not decided 29.0% against 27.3%).
- Found: `picture_adaptive.py` (stretch) and `draw_from_export.py` take a point's grid spacing from its name level, so a
  point that already exists at a coarser level is judged at the coarser spacing although its neighbours are at the
  map's. Measured on the uniform maps: brightness differs at 5.6 to 7.2% of escaped points (by more than 0.1 at 4.3
  to 5.6%); mean brightness 0.01 lower; full colour at 1.3 to 1.9 points fewer. The proof renderer uses the map's
  spacing. NOT DECIDED which is used for the figures; this morning's equal-mass pictures used the name level.
- Proofs: `pictures/hemisphere-proof-sheet.png` (as computed), `hemisphere-proof-geo-sheet.png` (geometric), 1200 px
  per disk, piece outlined; logs `experiments/hemisphere-proof-*.txt`. Order on the sheets: 1-1-1, 1-1.1-1.21, 1-1-2
  above; 2-2-1, 1-2-4 below.
- Data there is to draw from (lattice points across the disk): 1-1-1 level 14 in the wedge, subdivided (32,769; the
  proof used level 11 only); 1-1-2 level 11 (4,097), one window to 15; 2-2-1 level 10 (2,049); 1-2-4 and 1-1.1-1.21
  level 9 (1,025).
- NOT DONE: the equal-mass level-14 data in this renderer; full-size renders; any choice of final size.
- Measured (`experiments/hemisphere-geometric-stretch.txt`): how unevenly the lattice covers the geometric disk.
  Picture width (pixels across the disk) at which a pixel step is one lattice spacing along the most stretched
  direction, on 50 / 90 / 99% of the disk: 1-1.1-1.21 (level 9) 1029 / 1076 / 1085; 1-1-2 (level 11) 4107 / 4893 /
  5068; 2-2-1 (level 10) 2042 / 2554 / 2677; 1-2-4 (level 9) 993 / 1424 / 1552; equal masses unchanged. Area of the
  computed disk per unit of the geometric one, 1% to 99% of the disk: 0.90-1.11, 0.67-1.48, 0.61-1.64, 0.46-2.15.
  So the geometric picture is mild at every ratio: at worst (1-2-4) a lattice point covers between about half a
  pixel and two pixels of area when the picture is drawn at the lattice's own width.

### 2026-12-05: the escape discs for the paper, to the Mac's instructions (no new computation)

- Steve passed on instructions from the agent composing the paper's figures (the escape page must match the
  cylinder-set page, Figure 9, disc for disc). They settle the sphere question for the paper: the run's own disc
  (mass-weighted, equal-area), not the geometric one, not re-centred on the equilateral point.
- The paper's conventions differ from ours of 2026-11-24/30: bodies named by mass, 1 = lightest, 3 = second
  lightest, 2 = heaviest (ties by run body number); colours 1 blue, 3 green, 2 orange (so middle and heaviest are
  exchanged against `palette.for_masses`); the collision of 1 and 3 at the top, that of 1 and 2 next clockwise.
- `experiments/picture_paper_disc.py`: 1600 x 1600 RGBA, transparent outside, no marks; 3 x 3 samples per pixel.
  Made in `pictures/paper/`: `escape-disc-1-1-1.png` (level 11), `-1-1.1-1.21` (9), `-1-1-2` (11), `-1-2-2` (10, run
  masses-2-2-1), `-1-2-4` (9), and `escape-disc-1-1-1-level-14.png` (the subdivided wedge, averaged to level-11 cells
  first); `escape-discs.txt` lists per picture the run, level, turn, and page positions of the collisions, Euler
  points and L.
- CHECKED: no sample without data in any; not decided 60.8 / 55.3 / 35.4 / 37.6 / 27.3% as in the brief; equal
  masses: collisions at page angles 90, 330 (1-2), 210, Euler points at 30, 150, 270, L at the centre; 1-2-4: 1-3 at
  the top, 1-2 at 3.8 degrees, 2-3 at 213.7; Euler points satisfy the central-configuration condition to 1e-14.
  Looked at (`pictures/paper-disc-check-sheet.png`): 1-1-2 and 1-2-2 mirror-symmetric in the right way (the two
  equal bodies exchange colours across the axis).
- Brightness uses the map's spacing (see above). NOT DECIDED by Steve; said so in the list.
- NOT CHECKED: agreement with the Mac's own positions (the list is for that); the pictures at full size by eye
  beyond the reduced sheet.

### 2026-12-05: masses 2:3:4, a blind search for the stable island (Steve knows where it is; the search was not told)

- Asked by Steve: a new map at 2:3:4, which has a known stable island; colour escapes by body, and black for starts
  that do not escape for a long time. Masses scaled to total 3: (0.667, 1, 1.333); whole disk (no two masses equal).
- Pilot: uniform level 7, whole disk (`runs/masses-2-3-4/base.txt`, 51,428 starts, 72 s on 16 threads): escaped 59.5%,
  uncertain 37.6%, undecided at t = 1000 2.8%. `experiments/stable_search.py` (new): undecided with largest stretch
  below 1e4 as candidates, clustered (`experiments/stable_search-2-3-4-level-7.txt`, `pictures/stable_search-2-3-4-level-7.png`).
  The undecided stretches do NOT split into two groups: even spread over 1e2 to 1e10; candidates 389 in 351 clusters,
  most of one or two points along band edges. No island visible at level 7.
- Found: for undecided starts the file records no end state (Lambda, eps, E* are NaN), so a long excursion and a stable
  orbit cannot be told apart from the file. Test used instead: rerun to a later end time.
  `experiments/rerun_long.jl` (new): reruns a map's undecided starts with another tmax, into a separate file.
- All 1,458 undecided rerun to t = 1e4 (`rerun-level-7-t1e4.txt`, 46 s): 956 uncertain, 200 escaped (escape times
  10/50/90%: 1,107 / 1,871 / 5,848), 302 still undecided. The two largest candidate clusters of the first pass both
  survived: A at level-7 a -69..-66, b 106..109; B at a -107, b 1..7.
- Level-10 patches over both (`patch-A-10.txt` 6,538 starts, `patch-B-10.txt` 12,513; undecided rerun to 1e4,
  `patch-*-10-t1e4.txt`; pictures `pictures/stable_search-2-3-4-patch-A.png`, `-B.png`):
  A: 749 still undecided at 1e4 (11.5% of the patch), 710 of them in ONE connected region against the rim, centre
  (u, v) = (-0.750, 1.180), level-10 a -563..-526, b 837..874; largest stretch 10/50/90%: 1e4.3 / 1e4.9 / 1e5.9.
  The triangle there is nearly collinear with the lightest body (1) between the other two (sides r23 1, r13 0.423,
  r12 0.577). About 0.02% of the disk: 10 points at level 7, which is why the pilot showed only a speck.
  B: 155 still undecided (1.2%), largest cluster 22 points, lying along the edges of escape bands: not an island.
- So the search finds one island, A. CONFIRMED by Steve (2026-12-05): it is the island he meant. NOT CHECKED: stability beyond t = 1e4; the
  tuned settings at these masses (escape rule, tolerance, stretch limit). Cost: island starts run to the end time,
  so they are the slow ones (patch A's 1,089 reruns took 277 s, against 46 s for 1,458 at level 7).

### 2026-12-05 evening: 2:3:4 runs (Steve: full control of the machine for 36 h, 8 workers as the machine test advises; report every partial result)

- Plan agreed: the whole disk uniform to level 10 (then its undecided rerun to t = 1e4), and the island window A deep,
  refining its boundary and the chaotic sea around it but not its interior. Queue: `experiments/queue_2_3_4.sh`, then
  `queue_2_3_4_island.sh`; log `runs/masses-2-3-4/queue.log`.
- `experiments/island_zoom.jl` (new): one level deeper over a window (level-10 coordinates), uniform except that a new
  point inside stable cells of the previous level is skipped (stable = undecided at t = 1e4); `full` computes all and
  reports what skipping would have lost. Skipped points count as stable at the next level.
- The skip test, patch A at level 11, everything computed (19,391 new starts, 142 s; 3,263 undecided rerun to 1e4 in
  870 s, so the island's stable starts are most of the cost): stable 2,262, escaped 2,412, uncertain 14,717.
  Points inside cells with four stable level-10 corners: 1,725, of which 4 NOT stable, all at the ragged lower edge of
  the main lobe where thin chaotic fingers reach in (`pictures/stable_search-2-3-4-patch-A-11-skiptest.png`).
  With a margin (the neighbouring cells stable too): margin 1 skips 1,190 with 1 miss; margin 2 skips 771 with 0.
  Chosen (by me, under Steve's delegation): margin 1, the default of `island_zoom.jl` (MARGIN in the environment).
- `picture_paper_disc.py`: STABLE=<rerun file> draws starts still undecided there black. Test on level 7:
  `pictures/paper/escape-disc-2-3-4-level-7-test.png`. Seen: besides the island, lone black dots across the sea
  (undecided at 1e4 but almost surely slow chaotic starts). NOT DECIDED how to treat them (a later end time, or
  requiring a stable neighbour); to measure.
- How white is decided now (asked by Steve): white = :uncertain (stretch passed 1e10, the run is stopped, no body
  known), or undecided at t = 1000 when not rerun; escaped starts fade toward white with P (brightness only).
  Steve: record a colour for every pixel of the island zoom, even if the figure shows chaos white.
  `experiments/island_free.jl` (new): the uncertain starts of an island-window level run again in double WITHOUT
  derivatives (so no stretch limit) until a body escapes or t = 1000 -> `patch-A-<L>-free.txt`. NOT a verdict per start;
  meaningful as the colour mix over a region. Queued (`queue_2_3_4_island.sh`, restarted): level 11 free first, to
  measure its cost, then levels 12 and 13 each followed by its free run.
- Steve: "I'd like to know what makes each pixel that's white white, for future work." `experiments/reason_map.py`
  (new): per lattice point a code for why it has its colour (0 outside; 1 escaped full colour; 2 escaped faded, P > 0.1;
  3 uncertain, stopped at the stretch limit; 4 undecided at 1000 not rerun; 5 undecided at 1000, escaped by 1e4;
  6 undecided at 1000, uncertain by 1e4; 7 stable; 8 failed; 9 skipped island interior), with the trusted body, P, end
  time and the untrusted free-run body, -> `output/escape-engine/reasons/<name>.npz/.png/.txt`. To be made with every
  escape picture from now on. Made for the level-7 pilot and patch A at level 11. Patch A at 11: chaotic 70.8%, undecided
  then chaotic 5.1%, stable 11.6%, escaped faded 12.4%, escaped late 14 starts; NO escaped start at full colour there.
- Steve: a map with the undecided-but-not-chaotic starts dark grey. `picture_paper_disc.py` option UNDECIDED=grey
  (undecided at the end time drawn (80, 80, 80)). Made `pictures/paper/escape-disc-1-1-2-undecided-grey.png` ((1, 1, 2),
  level 11; undecided 2.80% of the disc) and crops `-rimspot.png`, `-edges.png`. Seen: the grey lies mostly as thin
  dark rims on the edges of the solid escape regions (starts at the edge of escaping, slow to leave), as a sparse speckle
  in the sea, and as ONE SOLID BLOB on the rim (collinear starts) with its mirror image on the other side: a candidate
  stable island at (1, 1, 2), like the 2:3:4 island. NOT CHECKED: rerun of its starts to 1e4.
- All final paper discs re-rendered with UNDECIDED=grey (`pictures/paper/escape-disc-<ratio>-grey.png`, sheet
  `escape-discs-grey-sheet.png`; originals untouched); the equal-mass level-14 path now separates undecided too (by area
  within each level-11 cell). Reason maps made for the five uniform maps (`output/escape-engine/reasons/`): undecided at
  1000 is 2.5-2.8% at every ratio, chaotic 58.3 / 52.5 / 32.6 / 34.9 / 24.7% (1-1-1, 1-1.1-1.21, 1-1-2, 2-2-1, 1-2-4);
  failed at most 4 starts. Seen on the sheet (mine): solid grey blobs on the rim at 1:1:2 (the pair already noted),
  1:2:2 (several) and 1:2:4 (two), a speck at 1:1.1:1.21, none at equal masses: candidate islands, NOT CHECKED (rerun to 1e4).
  Note: the level-14 log's "undecided (grey) 17.42%" counts samples with ANY grey in their cell, not grey area.

### 2026-12-05 ~20:40: 2:3:4 paused; a search for unknown islands in the existing maps (Steve)

- 2:3:4 queue stopped by hand (whole tree killed and checked: no julia, scripts or watchers left); disk level 10 at
  744,443 of about 3.3 million starts; resumes with `queue_2_3_4.sh` then `queue_2_3_4_island.sh`.
- `experiments/island_candidates.py` (new): clusters of undecided-at-1000 starts in a reason map, ranked by CORE (points
  whose four direct neighbours are undecided too; 8-neighbour clusters alone merge band-edge lines into large sprawls).
  Writes up to 150 sampled core starts of the top 12 clusters; `rerun_names.jl` (new) runs them to t = 1e4;
  `island_score.py` (new): ISLAND if at least 80% stay undecided. 4,467 starts, about 4 minutes on 8 threads.
- Result (`experiments/island_score-*.txt`): ONE island among 47 clusters of the five maps: 1:2:2 (run masses 2,2,1),
  centre (u, v) = (-0.634, -1.212), on the rim, collinear with run body 2 (mass 2) in the middle; 88.7% of 150 core
  starts undecided at 1e4 (2.7% escaped, 8.7% chaotic). Every other cluster 0 to 15% (slow, not stable), including the
  interior spot at 1:2:4 Steve saw ((+0.106, +0.069): 0% stable, 68% escaped by 1e4) and the rim blobs at 1:1:2, 1:2:4.
  Equal masses and 1:1.1:1.21: none. NOT CHECKED: clusters below the top 12, smaller than a core of 4, or islands smaller
  than the maps' spacing (the 2:3:4 island was 10 points at level 7); the 1:2:2 island's mirror image (upper half) is not computed but symmetric.
- Zoom of the 1:2:2 island queued (`queue_2_2_1_island.sh`, log `runs/masses-2-2-1/island.log`): window I (level-10
  a -520..-400, b -940..-814, cut from base.txt), level 11 full (skip test at these masses), level 12 skipping, free runs.
- Steve saw a black dot in the 1:2:4 grey disc "near 1:30 on the clock face, just inside the boundary". Located: page
  (1318, 214), r = 0.978 of the disc, run (u, v) = (-1.035, +0.917), level-9 lattice (-375, 332); it is not one of the
  listed clusters. Within 12 points: 33 undecided at 1000, no core. Rerun to 1e4 (`runs/islands/spots-1-2-4-t1e4.txt`):
  10 still undecided (30%, against 2-15% in slow regions), 3 escaped, 20 chaotic; the 10 are scattered (no two
  neighbours), stretches 3.6e3 to 5.7e9. So at level 9: a sticky patch of the sea, not a solid island; a chain of islands
  smaller than the spacing is not excluded. The two rim spots of that disc: slow (2 of 76, 0 of 5 stable).
  Queued (`queue_1_2_4_spot.sh`, after the 1:2:2 zoom): a uniform level-12 patch over the dot and its rerun to 1e4.
- 1:2:2 island, window I: level 10 rerun (1,856 undecided to 1e4, 323 s): stable 1,239 (10.2% of the window), a solid
  blade against the rim (`reasons/2-2-1-island-I-10.png`). Level 11 full (36,154 new starts): stable 3,691 new, escaped
  18,932, uncertain 13,531. Skip test at these masses, margin 1: 2,140 points inside stable level-10 cells, 1 not stable.
  Free run of the 13,531 uncertain: 30.8 s, 2.28 ms per start (cheap); 11,011 of the window's 18,081 chaotic points get
  a body, the rest stay undecided to t = 1000 even without the limit. `picture_reasons.py` (new): window pictures from a
  reason map, paper colours, stable black, chaos white; `-tint` tints chaos 25% by the free-run body
  (`pictures/2-2-1-island-I-11-paper.png`, `-tint.png`). Seen: a white halo hugging the island in the tinted picture,
  i.e. chaotic starts that do not escape by 1000 even freely: a sticky layer around the island.
- 1:2:2 island level 12 (skip, margin 1): 144,266 new points in the window, 10,599 skipped (7.3%), 133,667 run in 884 s;
  11,359 undecided rerun to 1e4 in 1,762 s (so the skip saved about 25 minutes); stable 4,185 new, escaped 75,496,
  uncertain 53,985, failed 1; free run of the uncertain 99.6 s (1.84 ms per start). Reason map
  `reasons/2-2-1-island-I-12`: stable 4.7% + skipped interior 5.5%; pictures `pictures/2-2-1-island-I-12-paper.png`,
  `-tint.png`, `-tint-edge.png` (3x crop of the lower edge). Window I done 22:08.
- The 1:2:4 dot, level-12 patch (16,638 starts, 47 s; 772 undecided rerun to 1e4 in 29 s): stable 171 (1.0%), in 154
  clusters, none with a core (no point whose four neighbours are stable); they sit as single points along the edges of
  escape bands and scattered in the sea (`pictures/1-2-4-spot-12-paper.png`, `reasons/1-2-4-spot-12`). So NO island
  there down to the level-12 spacing (0.00035): the dark dot at level 9 is a sticky part of the sea and band edges.
- After the spot: the paused 2:3:4 work resumes by itself (`resume_after_spot.sh`: queue_2_3_4.sh, then the island queue).

### 2026-12-05 ~22:20: 8:8:9 (Steve: "a pretty big looking island I want to explore"); 2:3:4 paused again

- 2:3:4 queue stopped again (tree killed and checked; disk at 978,991 lines). To resume: `queue_2_3_4.sh` then
  `queue_2_3_4_island.sh`.
- Pilot: uniform level 8 on the lower half (m1 = m2), `runs/masses-8-8-9/base.txt`, 102,673 starts, 436 s on 8 threads
  (4.2 ms per start): escaped 42.0%, uncertain 54.4%, undecided at 1000 3.6%. Grey disc
  `pictures/paper/escape-disc-8-8-9-level-8-grey.png`: a large mirrored pair of grey regions on the bottom rim.
- Clusters (`island_candidates-8-8-9-level-8.txt`): one dominant, core 675 / size 900, (u, v) = (+1.335, -0.303), on the
  rim, collinear with the mass-9 body (run body 3) in the middle; next has a core of 4.
- Rerun of 150 core starts to 1e4: 21.3% undecided, 0% escaped, 78.7% past the stretch limit. Without the limit
  (`rerun_names.jl` FREE=1, new option): 121 of 150 still bound at 1e4 (32 undecided with the limit too, 89 chaotic but
  bound), 29 escape at t = 1,800 to 9,000; the limit is passed late (median t = 2,134). The stable starts lie together on
  the rim side of the blob. So: a large long-lived sticky region of weak chaos, with a smaller true island on its rim
  side. Zoom queued (`queue_8_8_9_island.sh`, log `runs/masses-8-8-9/island.log`): window J (level-10 a 880..1024,
  b -384..-80), uniform level 10, rerun to 1e4, level 11 full, free run.
- 8:8:9 window J level 10 (34,695 starts, 715 s, 20.6 ms per start: slow, many run to t = 1000): at t = 1000, 42.7%
  undecided in one solid block against the rim. Rerun of the 14,828 to 1e4: 1,945 s. After it (`reasons/8-8-9-island-J-10`):
  stable 9.0%, undecided-then-chaotic 33.6% (the sticky zone), late escapes only 22. The stable set is NOT one island:
  two main lobes against the rim, cores 1,348 and 1,014, centres (+1.376, -0.246) and (+1.344, -0.396), plus two
  small pieces (cores 65, 36), all collinear with the mass-9 body in the middle, with ragged fringes on their rim ends
  (`pictures/8-8-9-island-J-10-paper.png`). Level 11 full started 23:17 (estimate 3-4 h).
- 8:8:9 window J level 11 full (finished 01:36): 103,575 new starts in 2,267 s; 44,446 undecided at 1000 rerun to 1e4
  in 5,759 s (the slow part, 130 ms per start); free run of 78,173 chaotic starts 305 s (3.9 ms per start). Level-11
  points: stable 9,412, escaped 15,990, uncertain 78,173. Skip test (third ratio): 5,956 points inside stable level-10
  cells, 4 not stable (1 in 1,500): (1933, -663) alone and three together at (2015..2022, -277..-269), probably a thin
  chaotic channel into the upper lobe; look at it before skipping at level 12. Reason map `reasons/8-8-9-island-J-11`
  (138,270 points, levels 10 and 11): stable 9.07% (same as level 10, so the lobes hold their size), undecided then
  chaotic 33.7% (a broad pink halo around both lobes, far wider than at 2:3:4 or 1:2:2), stopped chaotic 41.7%,
  escaped 15.5%, late escapes 84. Of the chaotic starts, the free run (to t = 1000) gives a body for only 34,300 of
  104,276: the rest are still bound. Clusters: two lobes, cores 5,725 and 4,383 (compactness 0.57, 0.39), and three
  small pieces near the rim (cores 384, 197, 84), all collinear, mass-9 body in the middle. Pictures
  `pictures/8-8-9-island-J-11-{paper,tint}.png`.

### 2026-12-06 01:37-03:22: 2:3:4 disk level 10 finished; rerun to 1e4 started
- After 8:8:9 level 11, the 2:3:4 queue was resumed (both scripts chained). Level 10 whole disk: 3,294,092 points,
  2,315,101 run this time (978,991 already there) in 6,333 s on 8 threads (2.7 ms per start; about 22k a minute).
  `wedge_levels.jl` fills rows top to bottom across levels 8-10 together, so a picture made part-way shows the lower
  part at level 7 (`pictures/paper/escape-disc-2-3-4-level-10-partial-grey.png`, 02:40).
- Grey disc `pictures/paper/escape-disc-2-3-4-level-10-grey.png` (1600 px): undecided at 1000 2.76% of samples, same
  as the other ratios; escaping body by paper name 1 43.8%, 3 13.2%, 2 2.4%. 91,096 undecided starts (levels <= 10)
  rerun to 1e4 from 03:22.
- 04:42: rerun of the 91,096 to 1e4 done in 4,791 s: stable 18,196, escaped 12,641, chaotic 60,259. Disc with stable
  black `pictures/paper/escape-disc-2-3-4-level-10-stable.png` (stable 0.55% of samples). Reason map
  `reasons/2-3-4-level-10` (3,294,092 points): full colour 15.4%, faded 43.9%, stopped chaotic 37.9%, late escape
  0.38%, undecided-then-chaotic 1.83%, stable 0.55%, failed 2. Island candidates over the whole disk: only island A
  (core 565, size 713, (-0.750, +1.180)) and one tiny collinear cluster near the bottom rim (core 8, size 49,
  (-0.186, -1.390); sides r23 0.306, r13 1.000, r12 0.695, so body 2 (mass 3) in the middle); untested. All other stable starts are scattered single points.
- The queue went on: island A level-11 free run (14,717 starts, 45 s), then island level 12 skip from 04:43.
- 2:3:4 island A level 12 (skip, margin 1), 04:43-05:25: 77,332 new points, 6,313 inside stable level-11 cells
  skipped, 71,019 computed in 761 s; 6,850 undecided rerun to 1e4 in 1,576 s; free run of 58,975 chaotic in 142 s
  (2.4 ms per start). Reason map `reasons/2-3-4-patch-A-12` (103,261 points, levels 10-12): stable 5.5% plus skipped
  interior 6.1%, undecided-then-chaotic 5.3% (a thin halo, unlike 8:8:9's broad one), stopped chaotic 70.9%, escaped
  12.2%. Pictures `pictures/2-3-4-patch-A-12-{paper,tint}.png`: the island is a large lobe on the rim with a pinched
  waist to a second smaller lobe and a sliver below, ragged comb fringes on the sea side. The free run gives a body for
  62,103 of 78,667 chaotic points, nearly all the lightest body (mass 2). Level 13 skip started 05:25.
- 2:3:4 island A level 13 (skip, margin 1), 05:25-07:48: 308,870 new points, 29,321 skipped, 279,549 computed in
  2,994 s; 23,173 undecided rerun to 1e4 in 4,975 s; free run of 235,645 in 580 s. Level-13 points: stable 6,622,
  escaped 37,282, chaotic 235,645, failed 0. Queue finished 07:48 (machine idle after).
- Reason map `reasons/2-3-4-patch-A-13` (412,131 points, levels 10-13): stable 3.0% + skipped 8.6%, undecided-then-
  chaotic 5.3%, stopped chaotic 72.1%, escaped 12.2%. Pitfall found: `skipped=` takes level-L coordinates, and the
  level-12 skipped file is in level-12 coordinates; giving both files as they are left the level-12 skipped points
  out (a checkerboard of light grey inside the island). Fixed by doubling the level-12 file into
  `patch-A-12-13-skipped.txt`. Pictures `pictures/2-3-4-patch-A-13-{paper,tint}.png` and `-edge` (2x crop).
- What level 13 shows: a straight cut through the waist between the two lobes, and the second lobe's left side a
  straight line too; the sea-side fringes are combs of rays. Not checked whether the straight edges are real (e.g. a
  separatrix of a periodic orbit at the waist) or an artefact; the sliver's square bottom end may be a skip-cell
  edge. Clusters: the main island (core 3,791, size 7,222) and three pieces (cores 397, 173, 44), all collinear.
- 2:3:4 second candidate (core 8 at (-0.186, -1.390)): uniform level-12 patch `runs/masses-2-3-4/spot-12.txt`
  (level-12 a -600..-480, b -4096..-3936; 15,074 starts, 44 s; rerun of 2,514 to 1e4, 166 s;
  `queue_2_3_4_spot.sh`). Reason map `reasons/2-3-4-spot-12`: full-colour escape 80%, stable 6.85%. Shape: a black
  wedge at the rim plus two black walls about 2 points wide lining a sticky gap (undecided at 1000, then late escape
  or chaotic) between two blue escape bands; no blob. Rerun of the 1,033 stable starts to t = 1e5 (385 s): 668
  chaotic, 200 escaped (median t about 15,000), 165 still undecided; the wedge (308) and the walls (725) behave the
  same. So not an island: slow, sticky starts on the band edges that look stable at 1e4. Lesson: "stable" = undecided
  at 1e4 lets such band-edge walls through; island A's core rerun to 1e5 started as the control.
- Control, island A to t = 1e5: 494 sampled computed-stable starts of the level-13 map (`island_candidates-2-3-4-
  patch-A-13-cores.txt`; the skipped interior is not in the sample, so these are the computed ring around it), 1,888 s.
  By cluster: main 118 of 150 still undecided, second lobe 86 of 150, piece 3 141 of 150, the square 9 x 9 piece 4
  8 of 44 (the rest chaotic; none escaped). By distance to the nearest non-stable point (level-13 cells): 1-2: 98
  undecided / 66 chaotic; 3-5: 188 / 71; 6-10: 28 / 4; > 10: 39 / 0. So the island is real and its interior holds
  at 1e5; the 1e4 boundary is fuzzy by a few level-13 cells (chaos that is slower than 1e4 eats in). The island's
  depth reaches 143 cells. Skipped points next to a non-stable point at level 13: 7 of 35,634 (2 cells: 23).
- 8:8:9 lobe cores to 1e5 started (cores file of `8-8-9-island-J-11`, up to 150 per cluster, 5 clusters).
- 8:8:9 lobes to t = 1e5: 684 sampled core starts of `8-8-9-island-J-11` (all computed: level 11 was full), 1,947 s.
  None escaped. Upper lobe (cluster 1) 140 of 150 still undecided, lower lobe (2) 139 of 150, rim pieces 98/150,
  60/150, 58/84. By distance to the nearest non-stable point (level-11 cells): 1-2: 96 / 96 chaotic; 3-5: 156 / 88;
  6-10: 55 / 2; > 10: 188 / 3. So both lobes are real islands at 1e5 (depth to 56 cells); the 1e4 edge is fuzzy by
  about 5 level-11 cells, more than at 2:3:4 in cells of its own level, as the broad halo suggested; the small rim
  pieces are mostly edge and only partly stable.

### 2026-12-06 ~09:20: the 2:3:4 waist (Steve chose "check the straight cut"); known orbits placed in island A
- At level 13 the waist is an X: two crisp straight edges cross at about level-13 (a, b) = (-4278, 6794); two opposite
  sectors stable (the two lobes, each lined by a 1-2 point black edge), two sectors chaotic (pink: undecided at 1000,
  chaotic by 1e4, the stretch limit reached later the nearer the line, e.g. t 1,471 -> 2,648 over 5 cells). Crop
  `pictures/2-3-4-patch-A-13-waist-reasons.png`. The "closest" column is ~1e-7 everywhere there (near-collinear,
  close approaches all the time), so it does not mark the lines.
- Zoom: uniform level 15 over level-13 a -4290..-4266, b 6782..6806 with the syzygy labels (EXTRAS=1),
  `runs/masses-2-3-4/waist-15.txt` (`queue_2_3_4_waist.sh`): 9,409 starts in 197 s, ALL undecided at 1000 (chaos is
  slow here), so the rerun to 1e4 is the deciding pass (running, about 250 a minute).
- The known 2:3:4 orbits of `src/sections/brake-342.ts` (masses 3, 4, 2 = our 2:3:4) placed in our disc by matching
  side ratios (shape up to reflection): the periodic brake orbit (collinear, x = 0.0770) at (u, v) = (-0.7530,
  +1.1926), on the rim; Hristov's stable H1 at (-0.7479, +1.1858) and H2 at (-0.7342, +1.2057). All three fall in
  island A: brake and H1 in the skipped interior (code 9), H2 on computed stable ground (code 7). So island A is the
  stability region around this brake orbit and Hristov's stable orbits; found blind by the search.
- Steve (2026-12-06): fill the grey; "choose one map and run every gray start first", then report. Chosen: 1:2:4
  (smallest, 21,879 grey of 823,468, uniform level 9; its "1:30" dot is already looked at). `queue_1_2_4_grey.sh`,
  after the waist zoom. Grey in the other final discs: 1:1:1 wedge 55,353; 1:1:2 184,551; 1:1.1:1.21 23,037;
  1:2:2 46,086 (about 330k in all, about 5 h at the 2:3:4 rate).
- Can the long Float64 runs be trusted (Steve)? Largest stretch of starts undecided at 1e4: 2:3:4 disk (18,196)
  median 5.9e5, 90% 1.0e9, 8,506 above 1e6; island A level 11 (2,262) median 9.3e4 (10%-90%: 1.9e4-9.6e5); the
  2:3:4 band-edge spot (1,033, not an island) median 1.2e4; 8:8:9 lobes (9,412) median 4.4e4. With tol 1e-12 the
  trajectory error is about tol x stretch: 1e-7 in the island, but up to 1e-3 for the disk's high-stretch half. And
  stretch at 1e4 does NOT tell island from band edge (the spot's is lower than the island's). Newton for periodic
  orbits (Steve's idea) was discussed: brake orbits = rest at a later time tau, 3 equations (size and shape
  velocities) in 3 unknowns (u, v, tau), Jacobian from the engine's (u, v) derivatives plus the acceleration; test
  cases exist (brake orbit x0, tau0 and Hristov H1/H2 in brake-342.ts). Not built.

### 2026-12-06 ~09:30: Newton for brake orbits (Steve: "if we could run the newton solver too that would be great")
- `experiments/brake_newton.jl` (Julia, on the engine): `scan u v tmax` lists the minima of the kinetic energy K(t)
  at step ends (seeds); `newton u v tau` solves velocities(tau) = 0 for (u, v, tau): residual the six velocities
  weighted by sqrt(m) (rank 3: momentum and angular momentum are zero), least-squares step with halving, Jacobian
  from the engine's (u, v) derivative parts at fixed time plus the acceleration; `stability u v tau` gives the
  eigenvalues of the 12 x 12 monodromy over 2 tau (all twelve initial entries carried as ForwardDiff parts).
- Tests against the known 2:3:4 orbits of `src/sections/brake-342.ts` (time unit conversion: ours = theirs x
  sqrt(243/8) = 5.511, from masses total 3 vs 9 and energy -1 vs -9^(5/3)/2):
  - Hristov H1: seed t = 68.63 (K 5.6e-8) from my placement; 5 Newton steps, quadratic, |R| 2.8e-12, cond 24.
    Found (u, v) = (-0.744025867607960, +1.179824998462157), tau 68.630736516901; in brake-342 coordinates
    x 0.0773074666, y 0.0142902207 = Hristov's to all 10 digits shown. tau/5.511 = 12.4526137 (7 TAU0 = 12.4526134).
  - Hristov H2: seed t = 78.415; 4 steps, |R| 6.3e-12. (-0.733609255370165, +1.204777362274040), tau
    78.435094116364; x 0.0855411271, y 0.0027112973 = Hristov's.
  - The collinear brake orbit: converges to the rim (-0.755058, +1.195779) with tau 9.804390662133 = TAU0 x 5.511
    (9.80439066214) to 11 digits. Convergence on the rim is linear (halving steps): the disc parameters are
    singular there (u^2 + v^2 -> 2).
- Stability: the monodromy loses 4 directions after the regularisation charts (rank 8: the charts take the centre
  of mass and its momentum to be zero; harmless, those are trivial). Of the 8 left, 4 are the trivial 1s (energy-time
  and rotation-angular momentum Jordan blocks, split numerically to 1 +- 1e-3) and 4 are the two non-trivial pairs
  (reduced problem: 3 degrees of freedom, a 4-dim Poincare map). H1: all on the unit circle (one pair -0.9967 +-
  0.0806i). H2: pairs 0.9696 +- 0.2446i and -0.5121 +- 0.8589i, on the unit circle: both linearly stable, as Hristov.
- First new result, 8:8:9: Newton from the centres of the two lobes (+1.3757, -0.2463) and (+1.3439, -0.3962), seeds
  t = 10.198 and 10.213, both converge to the rim with the same tau = 10.189049223617: rim points (+1.393857, -0.239085)
  and (+1.353151, -0.411076). One collinear brake orbit, period 20.378, at rest at the two rim points, one in each
  lobe. Monodromy: pairs 0.7510 +- 0.6603i and 0.6842 +- 0.7293i, unit circle: linearly stable. So the two 8:8:9
  lobes are the two ends of one stable collinear brake orbit.
- Waist rerun paused 09:38 at 3,976 of 9,409 (about 55 a minute, slower than estimated) so the 1:2:4 grey rerun
  (Steve's first step) runs now; resume with `queue_2_3_4_waist.sh`.
- 1:2:4 grey rerun (09:39-09:51, 699 s for 21,879): escaped 4,167, chaotic 13,425, still undecided 4,286, failed 1.
  Disc `pictures/paper/escape-disc-1-2-4-stable.png` (stable black 0.52%); reason map `reasons/1-2-4-level-9`
  (823,468 points: full colour 18.0%, faded 54.7%, stopped chaotic 24.7%, late escape 0.51%, undecided-then-chaotic
  1.63%, stable 0.52%, failed 2). Island candidates: 4,286 stable in 4,025 clusters, none with a core of 4: all
  scattered, no island at level 9.
- Newton probes from 6 random scattered stable 1:2:4 starts (`experiments/brake_probe.jl`, seeds = the 3 deepest K
  minima up to t = 300, then Newton and the monodromy). The orbits never come near rest early (deepest K minima
  0.006-0.2, against 5e-8 for H1), so Newton mostly lands far away (0.1-0.8 in the disc). Where it lands close
  (start (-0.4944, -0.6077): 5e-4 away, tau 39.65) the brake orbit is violently unstable (multiplier 5e9). Others:
  multipliers 30 to 1e8, some with one elliptic pair and one hyperbolic (e.g. a cluster of three orbits near
  (+1.2714, +0.6192), tau 90-95, multipliers about 9e4 and an elliptic pair). One converged to tau 0.96 at the rim
  (-0.094, +1.411), all multipliers near 1: a degenerate near-collision case, not trusted. No stable brake orbit
  with tau < 300 near any of the six. Consistent with scattered "stable at 1e4" pixels being sticky chaos, not tiny
  islands; only short brake orbits seeded from the pixel's own orbit were tried.
- Waist rerun resumed 09:52.
- Waist level 15 done 10:11 (rerun 5,345 more in 1,173 s after the resume; the pause cost nothing): 9,409 points,
  stable 77.1%, undecided-then-chaotic 22.1%, late escape 0.8% (`reasons/2-3-4-waist-15`). At 4x finer than level 13
  the X opens: the two chaotic wedges have rounded tips and do not meet; a stable neck about 15 level-15 cells wide
  joins the two lobes. The wedge edges stay straight and crisp at this scale (no comb fringe), so they are smooth
  boundary curves, and the level-13 X was a narrow neck below that resolution. Syzygy labels to t = 1000 do not tell
  the sectors apart (median 774-776 syzygies in all; the same first-pair mix), so the edges are not a change of
  early itinerary. Not explained: why these edges are smooth while the sea-side edges are combs.
- Grey rerun queued for the four discs left (Steve: "make it easy to stop"): `queue_grey_all.sh`, smallest first:
  1:1.1:1.21 (level 9), 1:2:2 (run 2,2,1, level 10), 1:1:1 (`wedge-double.txt`, level 11), 1:1:2 (level 11); outputs
  `rerun-level-L-t1e4.txt` beside each source (`rerun-wedge-double-level-11-t1e4.txt` for 1:1:1). Log
  `runs/grey-all.log`. Stop: `powershell -File escape-engine/experiments/stop_grey.ps1` (STOP file + ends the queue's
  bash and julia trees, checks nothing is left); or `touch runs/grey-STOP` to stop after the disc in progress.
  Resume: delete `runs/grey-STOP`, run the queue again (each rerun resumes from its file).
- 1:1.1:1.21 grey rerun (10:59-11:13, 817 s for 23,037): escaped 2,584, chaotic 16,192, still undecided 4,261.
  Disc `escape-disc-1-1.1-1.21-stable.png` (stable 0.52%), reason map `reasons/1-1.1-1.21-level-9`; 4,261 stable in
  4,003 clusters, none with a core of 4: no island at level 9.
- 1:2:2 grey rerun (11:13-11:51, 2,231 s for 46,086): escaped 7,072, chaotic 29,392, still undecided 9,622.
  Disc `escape-disc-1-2-2-stable.png` (stable 0.58%), reason map `reasons/2-2-1-level-10` (1,646,023 points: full
  colour 16.9%, faded 45.5%, stopped chaotic 34.9%, late escape 0.43%, undecided-then-chaotic 1.79%, stable 0.58%,
  failed 1). Clusters with a core of 4: island I (core 964, size 1,170, (-0.636, -1.212)) and a thin new one (core 38,
  size 130, compactness 0.10, (+0.471, -1.255), collinear, body 2 in the middle).
- Newton probes (`brake_probe.jl`, MASSES=2,2,1, seeds to t = 200): the new candidate's nearby brake orbits are
  unstable (a family near (+0.4811, -1.2174), tau 188-193, multipliers about 3,700 and 17): not an island centre;
  likely a sticky band edge like the 2:3:4 spot (not zoomed). Island I: a brake orbit at (-0.626426, -1.195016),
  tau 56.171 with one elliptic pair (0.9894 +- 0.145i) and one real pair 1.236 / 0.809 (mildly unstable; its third
  repetition at tau 168.51 gives 1.89 = 1.236^3), and a fully elliptic one at (-0.662208, -1.249592), tau 187.238,
  pairs 0.251 +- 0.968i and -0.9436 +- 0.331i (linearly stable), inside island I's box: a candidate centre.
- Steve shared the island-render archive used on two other machines (TypeScript: survey.ts, progress page, src/
  library). Read it: its 2.7-2.9x speed-up is JavaScript only (generated straight-line stage sums in dop853.ts, the
  3-body force unrolled, Levi-Civita legs reused), bit-identical; plus TS fixes (bracketed landing at a time near
  collisions, backward events, shape.ts cancellation of 1 + s1 near the 1-2 collision). Nothing for the Julia engine,
  except that startmap.jl has the same 1 + s1 cancellation in Z1 = sqrt((1 + s1)/2) (not checked). Not copied in:
  the local brake-342.ts, survey.ts and NOTES.md have uncommitted changes the archive lacks. Steve: carry on in Julia.
- 1:1:1 grey rerun (11:51-12:55, 3,810 s for 55,353): escaped 6,461, chaotic 38,950, still undecided 9,942.
  Disc `escape-disc-1-1-1-stable.png` (stable 0.45%), reason map `reasons/1-1-1-level-11` (2,195,100 points: full
  colour 8.9%, faded 30.3%, stopped chaotic 58.3%, late escape 0.29%, undecided-then-chaotic 1.77%, stable 0.45%,
  failed 1). Clusters with a core of 4: only two tiny ones next to each other (cores 9 and 6, sizes 60 and 36, at
  (+0.741, -0.891) and (+0.774, -0.927), not collinear). Newton probes: the deep seeds converge to the 2-3 binary
  collision on the rim, (+0.707107, -1.224744), with tau = pi/2 and pi exactly and all multipliers near 1: a
  collision, not a brake orbit (like the 1:2:4 tau 0.96 case). Lesson: brake_newton.jl should reject solutions at a
  collision point. No stable orbit found: no island for equal masses at level 11.
- `brake_probe.jl` now rejects collision solutions: a converged start whose triangle has smallest/largest side
  < 1e-4 is reported "COLLISION, not a brake orbit" (the 1:1:1 ones: ratio 5e-7 to 7e-7). The closest approach
  along the orbit cannot be used: real island orbits pass within ~1e-7 (2:3:4 island A). Checked: H1 is kept; the
  2:3:4 collinear orbit (tau 9.8044, side ratio 0.42) is kept, all four multipliers on the unit circle, and so is its
  8-fold repeat at tau 78.435.
- Reason-map colours changed (Steve: not the bodies' colours): now `palette.REASON` in palette.py, used by
  reason_map.py: 1 escaped full colour dark purple, 2 faded lavender, 3 chaotic white, 4 undecided not rerun yellow,
  5 late escape brown (was green), 6 undecided-then-chaotic pink, 7 stable black, 8 failed maroon (was red), 9 skipped
  dark grey, 0 light grey. `reason_redraw.py` redraws saved maps from their .npz; all 20 redrawn.

### 2026-12-06 ~14:00: cross-check of island A against the TypeScript island render (other machines)
- Steve shared the island render data of the 3:4:2 brake section (passes 1-4, README: commit 0dece5f, the pool's
  Rust worker for passes 3-4; "bound" = not escaped within 2,000 crossings of the I-maximum section). Stored
  unchanged in `output/section/island-render-2026-12-06/` (190 MB; the zips are in Steve's uploads).
- Map from their (x, y) (A at -1/2, B at +1/2, C = mass 2 at (x, y)) to our disc: Jacobi vectors, I = 1, Z1 made
  real, s3 taken as |.| (mirror), then Lambert. Check: H1's (x, y) maps to (-0.7440258676, +1.1798249985), our
  Newton result to 10 digits.
- Passes 1 + 2 (301,728 starts, spacing 6.25e-5) against our level-13 map `reasons/2-3-4-patch-A-13`, nearest
  lattice point: bound/stable 98,308; escape/chaotic 179,270; escape/escaped 15,349; bound/chaotic 7,192;
  escape/stable 1,580; bound/escaped 12; 17 outside our data. By distance to our stable boundary (level-13 cells):
  escape-but-our-stable 1,554 of 1,580 within 2 cells (nearest-point resolution at the edge); bound-but-not-our-
  stable 4,231 within 2, 1,343 at 3-5, 1,581 at 6-20, 49 beyond 20: their 2,000-crossing "bound" counts slow chaos
  as bound (their README: 3.8% of bound starts escape by 10,000 crossings), and our 1e4 edge is fuzzy by a few
  cells (the 1e5 control). So two independent codes (TS DOP853 + section criterion; Julia Vern9 + stretch limit)
  agree on the island; they differ only in the edge zone. The 49 far disagreements are not looked at.

### 2026-12-06 evening: the pink reason code; the island-picture pilot
- Pink (reason 6) = undecided at t = 1000, then stopped chaotic (sideways stretch past 1e10) in the rerun to 1e4.
  In 2:3:4 patch A level 13: 16,401 of the 23,173 rerun starts; the limit is hit at median t 2,404 (10% 1,130,
  90% 6,139). These are sticky orbits: they shadow the island's edge for a long time, then join the chaos. The
  "free" run tells nothing about them (it ran only to t = 1000, where they were undecided anyway).
- Precision, reasoned not yet measured: at the stop, Float64 round-off (1e-16) times stretch 1e10 is 1e-6, so the
  orbit is still followed accurately; what is lost is the pixel, not the orbit: a level-13 cell (spacing ~2.4e-4)
  times 1e10 is spread over far more than the whole phase space, so neighbouring starts of one pixel have unrelated
  fates. More digits (Double64) would give the fate of the exact lattice start, which is a noise sample at that
  scale, not a better picture. Precision would matter for the island edge only if stable orbits grew stretch fast;
  they don't (median largest stretch in the island 9.3e4).
- Pilot launched (`experiments/queue_island_pilot.sh`, log `runs/masses-2-3-4/pilot.log`, stop: `runs/pilot-STOP`):
  combined base `runs/masses-2-3-4/patch-A-base-13.txt` (patch-A levels 10-13, identical headers, 376,497 points);
  EDGE tile level-13 a -4272..-4208 b 6880..6944, STRIP tile a -4496..-4432 b 6560..6624; adaptive 13 -> 15 then
  uniform level 15 on each, all at tmax 1000, to compare picture and cost. Grey queue (1:1:2) paused meanwhile.
- Pilot results (14:08-14:35, 8 threads, tmax 1000):
  - Adaptive 13 -> 15 from the level-13 base refines almost nothing: EDGE 4 cells split, STRIP 44 + 74, no cell
    finished coloured. Why: the strands are thinner than a level-13 cell, so the level-13 lattice hits them only by
    chance and its escapes are all far over-stretched (P >> 1.6, the rule's split limit two levels from the target).
    Seen in the pictures (`pictures/2-3-4-pilot-{edge,strip}-13-vs-15.png`): level 13 is speckle, level 15 shows
    long strands, arcs, and on the edge tile layered whiskers along the island and a separate sticky lobe.
  - Uniform level 15 (66,049 points per tile): EDGE 922 s (14 ms per start wall; 30.5% undecided at 1000), STRIP
    246 s (3.7 ms). Escapes at 15 still mostly over-stretched (median P 2,000 / 650); the strands are carried by the
    few with P < 1.6 (65 / 604). Level 14 (every other point) shows the strands only faintly
    (`pictures/2-3-4-pilot-{edge,strip}-14-vs-15.png`).
  - Adaptive 15 -> 17 from the uniform level-15 STRIP (strand-following on): 1,612 + 4,031 cells split, 5,629 +
    13,686 new points in 51 s of running (21% of the level-15 cost), 1,439 level-17 cells finished coloured. The
    strands come out sharp (`pictures/2-3-4-pilot-strip-17-refined.png`, reason map `reasons/2-3-4-pilot-strip-17`).
    So: refinement works from level 15, not from 13. "Refine only where it matters" needs a fine enough base first.
  - Boundary costs: on the EDGE tile the t = 1000 undecided region has 2,305 boundary points at level 15 against
    119 stable-boundary points of the level-13 (1e4) map in the same tile (x19). A t = 1e5 run of a stable start is
    ~35 cpu-s (cores file), 4.4 s wall at 8 threads. Whole level-13 stable boundary 3,081 points: 1e5 there ~3.8 h;
    the level-15 boundary (~30-60k points) at 1e5 would be 35-70 h: too much.
  - Whole patch-A window at level 15: 10.25M points, of which ~0.72M lie in the level-13 island interior (skip),
    ~0.33M in the edge band (within 3 level-13 cells of stable).

### 2026-12-06 evening: the restructured code (origin/main 4232fd4) against our engine
- Steve's other machine pushed the restructure (80 commits: `compute/` = ThreeBody, `compute/studies/escape/` =
  Escape; old experiments in `slop/escape-engine-experiments/`, still `using EscapeEngine`). Not merged here.
  Checked out separately at `../choreographies-new` (detached worktree).
- Comparison: 2,000 random starts from each pilot tile (`runs/masses-2-3-4/pilot-{strip,edge}-15.txt`, seed 1),
  rerun with the new `Escape.run_many`, same settings line (identical text). Same verdict and body: 1,999 / 2,000
  (strip), 1,998 / 2,000 (edge). The 3 changes all sit at the stretch limit (largest stretch 9.2e9-2.8e10 on both
  sides of 1e10): rounding flips at the threshold. Bit-identical rows only 150 / 182: the arithmetic changed (the
  equations' restricted form), as expected. Same verdict: end time rel. diff median 1.5e-5 / 1.0e-6; sideways
  stretch of escapes |log10 new/old| median 1e-3, max 0.05 (12%), invisible in the brightness. Speed the same
  (10 s / 27 s for 2,000 starts on 8 threads, compile included). Script: scratchpad `compare/rerun_sample.jl`.
- So new runs from the restructured code can sit beside our data. Porting our run scripts is mostly the package
  name and paths (`run_many`, `reduce_name`, `RefineRule`, `refine`, `load_points`, `all_cells` all still in
  Escape; `run_to`, `Vern9Method`, `fix_time!` in ThreeBody); the Newton scripts need `cartesian_rhs!` ->
  `plain_rhs!`.
- Merged origin/main into the local branch `island-run` (local commit of our work first, then the merge; `main`
  untouched, nothing pushed). Our new scripts landed in `slop/escape-engine-experiments/`. The run scripts are
  ported to the new packages in `slop/escape-run/` (README there: what changed, what was checked: same verdicts on
  a level-15 patch, same split cells in a 15 -> 17 refinement, Newton on H1 to 8e-12 in tau).
- The monodromy needed one real change: the new SwitchingLeviCivita check refuses derivative directions that move
  the centre of mass, so the 12 directions are projected (the old code silently dropped them; same 4 zeros).
- Not bit-identical: compute/README says the equations' rewrite kept every bit, yet only ~8% of rows match to the
  last digit (end times differ ~1e-5 relative). Something else changed the arithmetic (run loop, derivative type,
  or package versions); not looked into, as verdicts agree.
- The Julia startmap still has Z1 = sqrt((1 + s1)/2) and divides by it: the cancellation near the 1-2 collision
  is fixed only in the TypeScript (`src/coords/shape.ts`, commit 2b4bdef). Far from island A.

### 2026-12-06 night: choices for the big island-A run (Steve: do items 1-3, and 5 where cheap)
- Interior skip, straight from level 13 to 15: a level-13 cell is skipped when its 4 corners and all their
  neighbours (margin 1) are stable at 1e4 in the level-13 map. Test: of the 14,652 level-15 points of the pilot
  EDGE tile it would skip, 0 are decided by t = 1000; of the 5,740 level-15 points at the waist (rerun to 1e4,
  `waist-15-t1e4.txt`) it would skip, 0 are not stable. Whole window: 42,661 level-13 cells, ~683k level-15 points.
- Stable components of the level-13 map: 676; sizes 45,329 (main), 1,462, 340, 25, 16, then smaller; 1,164
  stable points lie outside the two largest. The pink (sticky) starts spread far: within 5 level-13 cells of the
  main island 5,593 of 21,847, within 40 cells 17,403.
- Rerun band: undecided-at-1000 level-15 points within 5 level-13 cells of a stable component of >= 16 points
  (5 = the edge fuzz measured at 1e5). In the EDGE tile 74% of the band's level-15 points are undecided at 1000
  (B 3: 85%, 8: 60%, 10: 53%). Estimate ~180k reruns with the island's own edge cells, ~11 h at 8 threads. The
  undecided-at-1000 starts outside the band are left as they are (reason code 4).
- Frequencies (`slop/escape-run/frequencies.jl`): the render's section (maxima of I; crossing by bisection on the
  quintic Hermite interpolant of (q, v, a) between step ends) and its analysis (frequency.ts ported line by line:
  Hann window, zero-padded FFT, golden section; nuIn from (x' - X0) + i x'', nuTr from y' + i y''), plain Float64,
  plus the three deepest kinetic minima as Newton seeds. Check: the render's map (x, y) -> (u, v) gives H1 to 12
  digits; 48 random bound starts of render pass 1 at 2,000 crossings: |nu ours - theirs| median 5e-11 (nuIn) /
  1e-10 (nuTr), 90% 2e-9 / 9e-10; two differ (1.6e-2, 2.4e-3), both with diffusion ~ -2 (frequency moving 1%
  between halves: sticky, not tori). Mean crossing time 9.80 = TAU0 x 5.511, as it should be. ~1 cpu-s per start
  for 2,000 crossings. Against our own 2,000-crossing values on the 42 tori (diffusion < -4): 250 crossings median
  2e-6 / 90% 5e-5; 500: 8e-8 / 6e-6; 1,000: 2.5e-8 / 5e-6. Chosen: 500 crossings (~0.25 cpu-s per start).
- Sweep pilot (`slop/escape-run/plan_sweep.py`, `island_sweep.jl`; 156 tiles of 64 x 64 level-13 cells, island
  tiles first; files `runs/masses-2-3-4/sweep-15/`): tile 0 (interior) 40 starts, 65,496 skipped, 12 s. Tile 155
  (far sea) 65,536 starts in 144 s (2.2 ms per start), 751 undecided at 1000. Tile 14 (island edge) 33,768 starts
  (31,768 skipped) in 463 s (13.7 ms), 12,119 undecided at 1000. Tile 14 against the old-engine pilot at t = 1000:
  16,628 of 16,651 same verdict and body.
- The 5-step band was too narrow: tile 14's reason map showed the band's staircase edge, with sticky whiskers past
  it (of the 2,585 undecided starts left out: 33 within 5 steps, 2,054 within 10, 2,429 within 15, all within 30).
  Changed: every start undecided at 1000 is rerun to 1e4 (band13.txt no longer used). Cost: tile 14 9,534 + 2,585
  reruns in 1,786 + 198 s; tile 155 751 in 33 s. So ~41 min for a heavy edge tile, ~3 min for a sea tile.
- Of tile 155's 751, 125 stay undecided to 1e4 far out in the sea. They are not islands: the frequency pass shows a
  side passing 20x the start's size by crossing 3-8 (t ~ 300), a body on a long bound excursion not back by 1e4.
  The runner calls them undecided and the picture would draw them black. The frequency pass (or a size check)
  separates them; to do before the final picture.
- Frequency pass on all 12,870 rerun starts of tiles 14 and 155 at 500 crossings: 299 s. No tori by the render's
  test (drift < 1e-7) in tile 14; drift at 500 crossings median 10^-3.6 for its 4,121 stable starts. A sample of
  400 of them at 2,000 crossings: 25 escape (20x rule) between crossings 1,221 and 1,881 (t ~ 12k-18k, past our
  1e4); of the 375 bound, drift < 1e-7: 5, < 1e-5: 70, median 10^-3.75. So in this tile "stable at 1e4" at the
  edge is mostly sticky chaos, as the render's kicked-copies test found for the rim. Drift at 500 vs 2,000
  crossings correlates only 0.55: the settled test needs 2,000 crossings.
- Steve, 2026-12-06: the final colouring should tell chaotic-bound, chaotic-escape, nice (trusted, stripe) escapes
  and true tori apart. Stages for that: sweep (t = 1000, undecided rerun to 1e4); `sweep_free.jl` (every start
  stopped at the stretch limit run on without derivatives to t = 2e4, ~2,000 crossings, the render's horizon);
  `sweep_refine.jl` (strand-following 15 -> 17 per tile, base = the tile and its neighbours); frequency pass at
  2,000 crossings on the starts undecided at 1000 (tori: drift < 1e-7; long excursions; seeds); kicked copies of the
  unsettled rim (to write); the island interior's frequencies from the render's passes 1-2 (105,526 bound starts
  with nu, 54,655 of them drift < 1e-7; none at the box's edges; spacing ~0.7 level-13 cell), interpolated.
- `sweep_free.jl` 2e4 on the pilot: tile 155 51,424 chaotic starts in 51 s: 99.2% escape (time median 227, 90%
  824), 0.8% bound at 2e4. Tile 14 27,776 in 406 s: 88.3% escape (median 560, 90% 3,533), 11.7% (3,243) bound at
  2e4. Whole window ~4-5 h at 8 threads.
- `adaptive.jl` (slop/escape-run): cells now found from the loaded points instead of Escape.all_cells' scan of the
  whole lattice; ADAPTIVE_BASE takes several files. Port-test window 15 -> 17: split-15/16 and finished-15/16/17
  identical to the earlier run, 9 s instead of 79 s.
- Float64 vs Double64 (Steve: "are you sure we are really just sticking floating point?"; `slop/escape-run/
  precision_check.jl`, 343 starts of tile 14 by class, the sweep's three steps in each number type): nice escapes
  43/43, faded escapes 60/60, interior 60/60, chaotic 60/60, sticky 60/60 same final verdict and body; stable at 1e4
  59/60. Escape times at t <= 1000 differ < 1e-3 relative (the tolerance). Run on without the stretch limit to 2e4:
  chaotic 60/60 escape in both, but the same body only 35/60; sticky bound 23 vs 24 of 60 (same bound/escape for
  57), same body 19. So double decides everything that is decidable per pixel; past the stretch limit more digits
  only resample the single start, not the statistics. Double64 cost 27x (1,573 s vs 59 s).

### 2026-12-06 evening: the 1:1:2 grey rerun finished on the new code
- Resumed 17:38 (Steve: "continue finishing up those"): `slop/escape-run/rerun_long.jl` (ThreeBody + Escape),
  MASSES=1,1,2, source `masses-1-1-2/base.txt` level 11, to t = 1e4, 8 threads. 184,551 starts undecided at 1000;
  61,749 were done by the old engine before the 14:05 stop, the other 122,802 by the new code into the same file
  (same settings line, so run_many resumed it). Mixed file: per-start bits may differ between the two codes past the
  stretch limit; verdicts agreed on 99.9% in the restructure comparison. Estimate ~2.3 h (68 ms per start before).
- Ended 18:32: 122,802 starts in 3,246 s (26 ms per start; the old engine's first part ran 68 ms per start, but
  the two parts are different starts, so this is not a speed comparison). All 184,551: escaped 27,662, chaotic
  121,162, still undecided at 1e4 35,727. Reason map `reasons/1-1-2-level-11` (6,586,315 points: full colour 22.4%,
  faded 42.2%, stopped chaotic 32.6%, late escape 0.42%, undecided-then-chaotic 1.84%, stable 0.54%, failed 4; no
  code 4 left). Disc `pictures/paper/escape-disc-1-1-2-stable.png` (stable black 0.54%).
- Island candidates (`island_candidates.py`, now on the rerun map): 35,727 stable in 26,696 clusters, 4 with a core
  of 8 or more. The largest (core 209, size 1,535, compactness 0.01, centre (-0.791, -0.380)) is a thin black line
  along the edge of a large full-colour escape lobe (crop `reasons/1-1-2-level-11-cluster1.png`): slow escapes at a
  smooth lobe edge, not an island. The others sit where the earlier island test (`island_score-1-1-2-level-11.txt`,
  cores rerun to 1e4, made from the pre-rerun map) already called them "slow, not stable": (-0.348, -0.817) = its
  #4 (9.3% stable), (-1.098, -0.314) = #8 (10.7%), and the collinear rim blob (+0.471, -1.332) = #6 (6.0%), at the
  2-3 collision (r23 = 0.001; crop `-cluster4.png`). So no island at 1:1:2 at level 11; the full rerun agrees with the
  sample test. Note: this run overwrote the earlier `island_candidates-1-1-2-level-11.{txt,csv}`, `-cores.txt` and
  `reasons/1-1-2-level-11.*` (pre-rerun versions; they can be remade from base.txt alone); the score file is kept.
- All five grey discs are now filled (1:2:4, 1:1.1:1.21, 1:2:2, 1:1:1, 1:1:2). Islands: only 1:2:2's island I (and
  2:3:4's island A, 8:8:9's lobes from the earlier maps).

### 2026-12-07 ~01:00: level 10 for 1:2:4 and 1:1.1:1.21; a start check in the new code refuses 0.5% of 1:2:4
- Pilot (`slop/escape-run/disc_level.jl`, SAMPLE=4000 random new level-10 starts, 8 threads): 1:2:4 2.24 ms per start,
  1:1.1:1.21 2.81. Queue `slop/escape-run/queue_level10.sh` (log `runs/level10.log`) started 21:23 on 2026-12-06:
  1:2:4 level 10 (2,470,624 new starts) 3,001 s (1.22 ms per start), its 64,788 undecided rerun to 1e4 in 1,945 s;
  then 1:1.1:1.21. Reason map `reasons/1-2-4-level-10` (3,294,092 points: full colour 21.9%, faded 50.5%, chaotic
  24.6%, late escape 0.51%, undecided-then-chaotic 1.61%, stable 0.51%, failed 0.38%).
- The 0.38% "failed" are 12,439 `error ArgumentError` lines with 0 steps: ThreeBody's `check_start(SwitchingLeviCivita)`
  (compute/src/threebody/levicivita.jl:170, added in refactor 4.3) refuses them: "needs the centre of mass at rest at
  the origin; the start's derivative part 1 ... is at -2.5e-16 in coordinate 2". The tolerance is 64 eps times the
  sum of m|x| of that one coordinate of that one part; for a derivative part whose three terms nearly cancel this
  scale is tiny, and the rounding residue of masses not exact in binary (3/7, 6/7, 12/7) passes it. The old engine had
  no such check (level 9: 2 failed, other causes). Measured without integrating (check alone): 1:2:4 level 10, 824
  refused of 157,037 (0.52%); 2:3:4 island-A window (Andrew's run), 0 refused of 1,000,000 random level-15 starts.
  1:1.1:1.21 level 10 also hit (3,633 error lines by 00:35). 1:1:2 (0.75, 0.75, 1.5) and equal masses are exact.
  Not fixed yet (core code, Steve's call). Proposed: compare against the size of the whole part (all coordinates),
  so every start accepted now stays bit-identical; then delete the error lines and resume (run_many redoes them).
- Fixed (Steve: go ahead, 2026-12-07 ~01:30): `check_start` now scales by both coordinates of the part
  (Σ over bodies and x, y of m|x|), not one coordinate; any start accepted before is still accepted, so runs are
  bit-identical. Check alone again: 1:2:4 0 refused of 157,037 (was 824); 2:3:4 island A 0 of 1,000,000. Tests:
  ThreeBody fast 219/219 (row "invariance 6" still refuses derivatives moving the centre of mass), escape fast 308/308.
  The error lines of the two level-10 discs are removed and rerun by `queue_regions.sh` (step 1).

### 2026-12-07: five regions to see in more detail (Steve, from the zoom picker)
- `slop/escape-run/zoom_picker.py` draws the maps in run coordinates (one pixel per start; paper colours faded by
  P, stable black) and cuts 2048-px WebP tiles; the page (Leaflet, CRS.Simple) is the artifact "Escape zoom picker"
  (claude.ai/artifact/AHW36tyDfDaV2qG5KVNMvh, private), frames copied out as text. Checked: island A's Newton centre
  falls on a black pixel of the 2:3:4 map.
- Steve's frames (not nested; regions to see finer, then pick one or two for deeper zooms after a look):
  equal E1 u 0.912..0.975, v -0.515..-0.439; E2 u 0.408..0.463, v -0.615..-0.553; E3 u 0.741..0.788,
  v -0.262..-0.202 (the existing data there: strands at level 14 where followed, level-11 blocks elsewhere);
  1:2:2 swirls u -0.572..-0.377, v -0.634..-0.389 (level 10 now, 142 x 178 points); 2:3:4 saddle
  u -0.584..-0.338, v -0.012..+0.257 (level 10, 179 x 196; three strand families meet at a small knot).
- Run (`slop/escape-run/queue_regions.sh`, log `runs/zoom-regions.log`): uniform, equal masses at level 15 (2x the
  picture's level 14), the other two at level 13 (8x), each with a 2,000-start pilot and a rerun to 1e4 of its
  starts undecided at 1000. About 9.8 M starts, estimated 5-6 h on 8 threads after the level-10 queue (~02:30).
  Not run: free runs of the chaotic starts (the paper colouring draws them white either way).
- Level-10 queue ended 02:06: 1:1.1:1.21 level 10 took 10,029 s (4.07 ms per start; its 4,000-start pilot said
  2.81, the level-9 run suggested ~4: a small random pilot can underestimate by ~1.5x), its 69,351 undecided rerun
  to 1e4 in 1,941 s. Night queue started 02:07 with the repair of 12,439 refused 1:2:4 starts.

**Night regions, first three (2026-12-07 08:30).** Repairs of the refused level-10 starts done 02:09 (1:2:4 12,439, 1:1.1:1.21 6,040; none refused again). Region runs, full speed vs 2,000-start pilot: E3 level 15 1.50 M starts 1.90 ms (pilot 4.42); S-1-2-2 level 13 1.60 M 2.99 ms (pilot 4.97); E2 level 15 1.87 M 2.27 ms (pilot 9.49); X-2-3-4 2.22 M 1.78 ms (pilot 4.65). Tonight the pilots *over*estimated 1.7–4x (random samples hit the slow chaotic starts more? not checked), the opposite of the 1:1.1:1.21 level-10 underestimate: pilot ms per start is good to a factor of a few either way. The reruns to 1e4 took 18–43 min each (35–61 k undecided starts). Reason maps reasons/region-{E3-equal,S-1-2-2,E2-equal} (no failures or errors): escaped 48.7% / 66.7% / 29.4%, chaotic 48.5 / 30.6 / 68.7, stable at 1e4 0.52 / 0.49 / 0.34. Pictures pictures/zoom-regions/<key>.png; added to the zoom picker (version 1796661182-0dac) as maps of their own. S-1-2-2 shows a nest of closed rings around one point (about 480, 1020 px in the picture), a candidate island, not yet looked at.

**Night regions done (2026-12-07 11:31).** X-2-3-4 rerun: 61,174 undecided starts to 1e4 took 4,806 s (the longest rerun). E1 level 15: 2.58 M starts at 2.39 ms (pilot 11.13), rerun 55 k in 1,667 s. Queue ran 02:07–11:31, 9.4 h. Reason maps region-X-2-3-4 (escaped 52.9%, chaotic 44.3%, stable 0.54%) and region-E1-equal (escaped 32.3%, chaotic 65.5%, stable 0.39%); no failures or errors in any region. Pictures in pictures/zoom-regions/; picker version 1796672032-11d6 has all five. Seen in the pictures, not yet looked into: E1's large orange tongue (top middle) and the orange blade (lower middle) have black edges (stable at 1e4) along one side only.

**Paper zoom figures (2026-12-07 afternoon).** Steve wants a figure sequence: print 1 the whole disc with an outer frame B; print 2 three panels: B with the night region in it, the night region with the deeper frame in it, the deeper frame (placeholder until computed). First figure: 1:2:2 and equal masses (2:3:4 comes in a later section of the paper). Runs, in one queue (slop/escape-run/queue_paper.sh, jobs in runs/paper-jobs.txt, reread before each job, so it can be reordered while it runs):
- S2 (deeper frame in region S, 1:2:2): level 16, 944 x 1336, 1.82 ms per start (pilot 4.46).
- B-1-2-2: level 11 a -1052..-72, b -1370..-90 (981 x 1281); level 10 alone would be 491 x 641, too soft for a panel next to ~1,300 px ones. Pilot 7.37 ms (shared cores), 2.8% undecided.
- E1z (deeper frame in region E1, equal): level 17 a 87944..88839, b -41984..-40817 (896 x 1168; picker: level 14 a 10993..11104, b -5248..-5103, 6.5x inside E1). Pilot 10.3 ms (shared cores), 1.6% undecided. The equal-mass B needs no run: the level-14 wedge already gives ~2,000 px.
- X2 and B-2-3-4 (2:3:4) queued after them, only to keep the machine busy.
Also: the picker's frames lived only in the browser's localStorage and were lost when the artifact was republished; the chosen frames are now in zoom-picker/frames.json, loaded when a map has none.
- Colour flip found by Steve in the trial figure: adaptive-wedge14f-stretch-white.png (picture_adaptive.py) colours by palette.for_masses (middle body red-orange, heaviest green; equal masses: body 2 orange, 3 green), while the paper (picture_paper_disc.py) and zoom_picker.draw colour by (mass, body): blue, green, orange (equal masses: body 2 green, 3 orange). So the old wedge picture had green and orange swapped against the paper. picture_adaptive.py now takes PICTURE_COLOURS=paper; made adaptive-wedge14f-stretch-white-paper.png, checked: 86.4% of pixels identical, and every differing pixel (sampled every 4th) is an exact green<->orange swap at the same fade. The picker's equal-mass map and the figure use it. (palette.for_masses itself still differs from the paper rule; anything else drawn with it would have the same swap.)
- S2 complete: rerun of 33,174 in 845 s; stable at 1e4 0.49%, no failures. Trial figure pictures/paper/zoom-figure-trial.png (slop/escape-run/paper_zoom_figure.py), every panel cropped to 3:4 inside out.
- Steve: four columns, the fourth one zoom deeper (inside S2 and inside E1z); the whole discs get the outer frame B drawn on them as their own prints. paper_zoom_figure.py now takes rows of any length; S2 added to the picker as its own map (E1z once computed), for drawing the fourth frames.
- Page orientation (Steve: the paper's discs stay as they are; the zoom panels must line up with them). picture_paper_disc.py only turns the run's disc (page angle 90 + SIGMA (t - theta13), SIGMA = +1 for 1-1-1 and 1-2-2, no flip): equal masses -90 deg (theta13 = 180), 1:2:2 run as 2,2,1 +41.81 deg (theta13 = 48.1897). paper_zoom_figure.py now turns every panel by that and crops page-upright boxes inside the turned run windows, nested inside out; panels square (equal-mass windows are landscape on the page, so 3:4 portrait would lose a third of E1; for the turned 1:2:2 the shape costs the same either way). Cost of the 42 deg turn: the largest square inside a run window W x H is min(W, H) / (cos + sin) = min / 1.41 (S2: 664 of 944 points). Checked: the first panels against the same page boxes cut from escape-disc-1-1-1-level-14-grey.png and escape-disc-1-2-2-grey.png agree by eye in orientation and colour. Picker: page-oriented maps (turn field in maps.json; readout and frames go back to the run through R(-turn); a frame reports its page box and the run window covering it). Checked: a test frame's run window centre agreed with the page box centre to a point; S2-page tile against the figure's panel: correlation 0.986 (WebP and resampling).
- Panel shape decided (Steve 2026-12-07): square for the paper ("I like the tall! But I think the square are probably the better fit for the paper"). Tall 3:4 kept as an option: ASPECT=0.75 python slop/escape-run/paper_zoom_figure.py (writes zoom-figure-trial-aspect-0.75.png); it keeps 53-62% of the equal-mass windows against 70-83% for squares. Open: the E1z frame sits on the right edge of the E1 panel after the turn (a wider E1 window on that side, about 40 min, would centre it).
- Steve: he keeps drawing tall frames and we compute the whole frame (the run window covering it); the paper prints the square crop inside. So each square panel is the frame's full width, placed as near the middle of its height as containing the next frame allows.
- Discs with the zoom square: slop/escape-run/paper_zoom_discs.py draws the figure's first-panel square (same turn and crop) on escape-disc-1-1-1-stable.png and escape-disc-1-2-2-stable.png -> pictures/paper/<disc>-zoom-square.png. Squares: equal 186 px, 1:2:2 272 px of 1600. Only the outer square is drawn; the next one would be 36 / 77 px.
- 1:2:2 fourth frame (S3, drawn on the S2 page map): page box X -868.1..-797.4, Y -34053.4..-33982.8 (level-16 units), 9.4x inside the S2 panel; computed at level 19, window a -186796..-185995, b -198804..-198003 (802 x 802 covering the turned square; square 566 points). Pilot 8.85 ms (shared cores), 2.9% undecided. E1z moved ahead of S3 so the equal fourth frame can be drawn sooner.
- B-1-2-2 done 16:32 (level 11, 1.26 M starts; rerun 35,524 in 1,356 s); stable 0.53%, no failures. The figure's first 1:2:2 panel now uses it (695 points across, was 348 from the level-10 disc).

### 2026-12-07 ~16:20: island-A sweep results returned (Andrew's side)
- Arrived as island-A-2-3-4-sweep-15.zip (936 MB; 2.3 GB unpacked) on Steve's laptop, copied here, unpacked to runs/masses-2-3-4/sweep-15-andrew/island-A-2-3-4-sweep-15/ (kept apart from our own pilot tiles in sweep-15/). NOT the layout of HANDOFF.md: config.json (plan, the four settings lines), results.jsonl (one record per tile column: counts, seconds, host, machine id, worker "version", lease), files/tile-<k>{,-t1e4,-skipped,-free,-freq}.txt. Run distributed: hosts air, LAURENCE, DESKTOP-DKQV8D5, steves-air.lan; 7 machine ids; 6 worker version labels (1cb51cc95acb 23,981 columns, c8ae4d1105b9 14,819, 7a5c87047c33 763, 5bb585bfe4f5 201, 885a9e2f4100 167, b12baa238471 18), none of them a commit here. So the provenance of the code is not known from the files; audited before use (slop/escape-run/audit_sweep.py and .jl).
- Settings lines identical to our runner's (Vern9, Float64, tol 1e-12, ratio 0.1, margin 5, stretch limit 1e10, tmax 1000 / 1e4 / free 2e4 without derivatives; frequencies.jl crossings 2000). 156 tiles, 39,949 columns, none twice; 5,895,920 starts with results, 687,280 skipped, 0 errors.
- First audit was wrong twice (my assumptions, not the data): free runs hold every start chaotic at t = 1000 OR after the 1e4 rerun (as sweep_free.jl), and results.jsonl counts final verdicts. Fixed. Tiles at the domain edge are partly outside the domain (island A is at |(u, v)| ~ 1.38, edge sqrt 2): the uncovered points are being tested against INSIDE.
- Direct check against our own Dec 6 pilot tiles 0, 14, 155 (whole tiles, made here): t = 1000 pass and 1e4 rerun bit-identical (verdict, body, t to the last digit) for all 99,344 + 12,910 starts, whichever host ran them (tile 14 mostly on "air", a Mac). Free runs (2e4, no derivatives, chaotic orbits run on past the stretch limit): bit-identical on the Windows hosts (DESKTOP-DKQV8D5, LAURENCE: 100% incl. t, 56,814 runs), but on the Macs (air, steves-air.lan) only 59-81% same verdict and body, 8-30% same t. Reading: last-bit floating-point differences between Apple ARM and x86 grow without bound on chaotic orbits once nothing stops them; the stretch-limited passes never get there. So free-run results are per start CPU-dependent (as the brief already treats body_free: untrusted), valid only as statistics; the pass-1 and 1e4 data are exact.
- 3.65 M tile points with no result and not skipped: the edge tiles (25 tiles hold none), being tested against INSIDE (audit_sweep.jl).
- Audit of the returned sweep finished (audit_sweep.jl, 1 thread): the 3,646,817 uncovered tile points are all outside the start domain, and all 6,583,200 computed or skipped starts inside: PASS. Recomputed here, per worker version: t = 1000, 1,092 starts, 100% same verdict, body and t; 1e4 rerun, 240 starts, 100%: PASS. Free runs 2e4: versions 1cb51cc95acb and 7a5c87047c33 100% identical, the Mac version c8ae4d1105b9 37/60 same verdict and body (12 same t): the CPU dependence found above, not an error. The sweep's pass-1 and 1e4 data are accepted as exact; free-run data as statistics only.
- 2026-12-07: Steve also brought the Dec 6 brake-section island render (3:4:2, TypeScript survey.ts at commit 0dece5f, not in this checkout; render passes 1-4 plus extras, 505,338 starts) into output/escape-engine/runs/island-render-2026-12-06/. A separate study from the escape sweep.
- Whole island-A picture from the returned sweep (picture_sweep.py now takes the tile folder): reasons/2-3-4-sweep-15 and pictures/2-3-4-sweep-15-{paper,tint}, 3073 x 3329, 6,583,200 lattice points. Escaped full 9,363, faded 782,154, chaotic 4,671,585 (71%), undecided then escaped by 1e4 2,942, uncertain by 1e4 350,243, stable at 1e4 79,633, skipped interior 687,280. Light grey upper left: outside the start domain. The pink 1e4-uncertain band hugs the island; the tint (free-run body) is nearly all one body, and is statistics only (Mac tiles differ per start).
- Island A in the Agekyan-Anosova domain (Steve asked; picture_sweep_anosova.py): of the six role choices only body 2 (mass 3) left, body 3 (mass 4) right, body 1 (mass 2) over D holds the sweep window. That is the mirror of export_anosova.py's heaviest-left convention, where the island lies at x < 0, outside D. The window lands at x 0.038..0.107, y 0..0.082: at the bottom of D, the island sitting on the collinear edge y = 0 (the start domain's straight edge in the disc picture). Stretch nearly uniform there (59,000..62,400 lattice spacings per unit of D), so K = 63,000: pictures/2-3-4-sweep-15-anosova-{paper,reasons}.png, 4670 x 5329, nearest lattice point per pixel, no start recomputed; -whole.png marks the box in D.
- Clipped (Steve asked): largest axis-aligned rectangle of the D box with data at every pixel (in D, in the window, not outside the start domain), exact search over all 4670 x 5329 pixels: 2837 x 2763 px, D x 0.04915..0.09418, y 0..0.04387 (its bottom is the collinear edge), 58% of the pixels with data. pictures/2-3-4-sweep-15-anosova-{paper,reasons}-clip.png; -whole.png marks it in blue.
- What the island is (Steve asked, 2026-12-07; measured on the returned sweep, no new runs):
  - Pink (undecided at 1000, stopped at the stretch limit 1e10 in the 1e4 rerun; 350,243): stop time 10% 1130, median 2395, 90% 6133. In the free runs 85% escape (median t 2547); survivors 68 / 36 / 22 / 15% at t = 2e3 / 5e3 / 1e4 / 2e4, still thinning at a slowing rate (heavy tail, as a sticky layer). Read as chaotic, outside the island, whatever their escape time; caveat: near-collision jumps of the stretch not ruled out (check the stretch's growth along a sample of orbits).
  - Black (bound at 1e4, not at the limit; 79,633): largest stretch 1e4..1e6 for 49%, 1e8..1e10 for 21%. Growth from t = 1000 to 1e4 (a torus: about 10x): up to 30x 39%, 30x..1000x 35%, over 1000x 26% (thresholds a rough choice, not calibrated). So the black overstates the island; it is an upper bound. Proposed, not run: a sample of black edge points to 1e5 (the spot-12 1e5 control exists).
  - Open, for Steve and the paper: "island" = regular (quasi-periodic) orbits, or = starts that never escape? With three degrees of freedom tori do not wall regions off, so the two can differ; finite runs bound the second from above only.
- Section examples (Steve asked: one orbit clearly on a torus, one not). section_points.jl writes frequencies.jl's section points (x', y', x'', y''); picture_section_slice.py draws them. Torus: start 15-level (14, -8565, 13529), drift 1e-9, nuIn 0.33567, nuTr 0.07016 (reproduced here to 1e-10 at 2,000 crossings); run to 100,000 crossings it stopped at the step cap after 22,555 crossings (t 221,140), still bound, rates the same to 1e-7. Chaotic: (15, -17743, 26923), drift 1e-1.9, bound for all 2,000 crossings in the sweep; here nuTr 0.126 against the sweep's 0.112 (chaos: another machine, another path), and run on it escaped at crossing 5,203 (t 51,051). First try, plain projections to (x' - X0, x'') and (y', y''), misleads: a 2-torus in the 4-dimensional section projects to a filled region, and the chaotic orbit looked tidier. Kept: a second cut, transverse phase (angle of (y', y'') each scaled by its spread) within +-0.02 pi of 0, drawn in the in-line plane: the torus gives a closed curve (421 points, short dashes = the slice width), the chaotic orbit a loose scatter (186). pictures/2-3-4-section-slice.png; data runs/masses-2-3-4/section-examples{,-100k}/. matplotlib is not installed; pictures with PIL.
- E1z (equal masses, level 17, 1,046,528 starts) finished 18:07 (86 min + 8 min rerun of 15,637 to 1e4): reasons/region-E1z-equal (escaped 29%, chaotic 70%, stable 0.25%). In the paper zoom figure as the third equal-mass panel (896 points across); picker maps E1z-equal and E1z-page published (version 1796695731-6a15), the paper's square as frame 1 of E1z-page (it spans the whole window's width). S3 (1:2:2, level 19) running since 18:07.
- Section pictures for Steve: plain (picture_section_naive.py: light body's position (x', y') at each crossing; torus a thin sharp-edged band, chaos a fuzzy blob) and unfolded (picture_section_donut.py: transverse angle of (y', y'') as the long way round, in-line pair (x', x'') as the tube's cross-section, 3D in perspective): the torus orbit lies on a clean twisted doughnut surface, the chaotic one fills a fuzzy solid cloud. pictures/2-3-4-section-{naive,donut}.png.
- Correction asked by Steve: the first chaotic example (15, -17743, 26923) was pink (1e4 rerun stopped at the stretch limit, t 2,900), not in the island. Replaced by a chaotic orbit inside the black island: 379 black starts have drift -2..-1 with in-line/transverse amplitudes < 0.02 / 0.04 (as small as the torus's). Three run to the step cap (about 22,600 crossings, t about 222,000): all still bound, drift -2.0 / -1.7 / -1.8. Drawn: (15, -17859, 27067) beside the torus (14, -8565, 13529), both black: pictures/2-3-4-section-{donut,naive}-island.png. The torus is a thin twisted doughnut surface; the bound chaotic orbit fills a solid doughnut. So the black region holds bound chaotic orbits too (the island-definition question).
- Plain projection to three of the four section coordinates (x', x'', y'), y'' dropped (PROJECT=1 in picture_section_donut.py; Steve asked why not just project): the torus is a thin surface folded onto itself (the (y', y'') circle squashed to a segment), with a clear grid of crossing lines; the bound chaotic orbit a solid cloud. pictures/2-3-4-section-project3.png.
- Three-panel figure (Steve): the two island orbits projected to (x', x'', y'), purple (quasi-periodic) and crimson (chaotic, still bound), plus the clipped Anosova island (interior black) with each start marked: picture_section_pair.py -> pictures/2-3-4-section-pair-island.png. Starts placed by inverting the D -> disc map (grid search, Newton; error ~1e-11 lattice spacings), using the clip geometry now saved by picture_sweep_anosova.py (2-3-4-sweep-15-anosova-clip.json). Both land on black pixels; the chaotic start is at the island's ragged edge (a pink pixel next to it), the quasi-periodic one at the edge of the upper lobe near the pinch.
- Steve: the two section examples were both at the island's edge (my error: the sweep's frequency files hold only edge starts; the interior was skipped). Replaced by interior starts from the Dec 6 render, pass 1 (225 x 337 grid, h 1.25e-4, frequencies on the whole island). Depth = 8-neighbour grid steps to the nearest escaping start (deepest 59). Interior chaos is mild: depth 25-40 drift > -4 in 3.7%, > -3 in 0.2%, max -2.77; depth 40-60 max -2.95; no start with drift > -2.5 at depth >= 15. Chosen, given in render coordinates (= D of picture_sweep_anosova.py), run to the step cap (about 22,640 crossings, t about 222,000), both still bound: torus (0.073625, 0.008250), depth 56, drift -9.45 (render) / -9.38 (here), rates reproduced (0.3124, 0.0768); chaotic band (0.069250, 0.010250), depth 26, drift -2.89 / -3.33 (first try (0.067625, 0.013500), depth 14, drift -2.30 / -2.84, looked too near the edge in the picture: the pink layer reaches further in than the render's escapes). section_points.jl takes render starts ("friend x y"). The torus unfolds as a clean cylinder; the band orbit fills a fuzzy volume. pictures/2-3-4-section-pair-island.png.
- S3 (1:2:2, level 19, 643,204 starts) finished 18:37 (missed until 19:00: no watcher was set on it). reasons/region-S3-1-2-2: escaped 64%, chaotic 34%, stable 0.44%. In the zoom figure as the fourth 1:2:2 panel; that row is complete. Equal-mass row waits for Steve's fourth frame drawn on E1z-page. Queue now on X2-2-3-4, then B-2-3-4.
- Steve's fourth equal-mass frame (on E1z-page): page box X -41527.4..-41426.8, Y -88359.0..-88223.8 (level-17 units, turned -90), 6.6x deeper than E1z in the picker. Level 20 so the square panel has 811 points across (level 19: ~400, coarser than the others): window a 705788..706874, b -332222..-331412 (page box + 2 points margin), 881,557 starts, ~75 min at E1z's 4.95 ms/start + the 1e4 rerun. Queued as E1z2-equal after X2 (paper-jobs.txt); watcher set; frame 2 of E1z-page in the picker; figure's fourth equal panel framed (E1z panel 8.8x the next).
- Frame lines thickened (Steve): zoom panels white 11 / dark 5 px of 900 (was 7 / 3), discs white 13 / dark 6 of 1600 (was 9 / 4).
- 19:13 E1z2 moved ahead of X2 (Steve): paper-jobs.txt reordered, STOP file, X2 julia tree ended (X2 file ends on a whole line, ~1.0M of 2.07M starts; uniform_patch resumes), queue restarted (queue_paper.sh 1) at 19:13:44 on E1z2; X2 resumes after it. Expected E1z2 finish ~20:35.

### Per-start export of the island-A sweep (2026-12-07)

For the stable-story write-up (the Mac agent's request): output/escape-engine/exports/island-A-2-3-4-sweep-15/
starts.txt.gz (239 MB, one line per start: main verdict, 1e4 rerun, 2e4 free run, largest stretch, tile, host) and
README.md; script slop/escape-run/export_sweep_starts.py. Counts: 5,895,920 computed (791,517 escaped, 4,671,585
chaotic, 432,818 undecided, 0 failed) + 687,280 skipped interior. Every undecided start was rerun to 1e4; free runs =
all 5,021,828 chaotic starts (main 4,671,585 + rerun 350,243). P = (−0.755058, 1.195779) is on the rim (a ≈ −17495,
b ≈ 27707, tile 12): every computed start within 2 spacings is bound to 1e4, largest stretch 3e4..2e5 (black).

### The sweep split by the free run, in D (2026-12-07)

For the Mac agent: pictures/2-3-4-sweep-15-anosova-free{,-legend}.png and .txt (slop/escape-run/picture_sweep_free_anosova.py),
upright in D, P marked. Of 6,583,200 starts in the window (counts = area fractions, Lambert is equal-area): escaped
(main or 1e4 rerun) 12.07%; chaotic then escaped in the free run 74.96%; chaotic and still bound at 2e4 1.32% (87,045,
1.73% of the chaotic starts; they hug the island's edge); stable 1.21%; skipped interior 10.44%. P lands on D at
(0.07700356, 0), the frequencies.jl X0 (map error 3e-13). Also pictures/2-3-4-sweep-15-reasons-P.png (disc, P ringed, zoom).

### Escape times and "bound at T", in D (2026-12-07)

Steve: a heat map of when each start escaped; "bound at 5k? 4k?". slop/escape-run/picture_sweep_times_anosova.py ->
pictures/2-3-4-sweep-15-anosova-times{,-legend}.png, -bound.png (six panels), -times.txt. Escape time: main run or 1e4
rerun if it escaped there, else the free run's (fresh run from t = 0, to 2e4). Computed starts bound at t (of 6,583,200;
the 687,280 skipped interior extra): 1000 13.43%, 2000 7.79%, 4000 5.11%, 5000 4.52%, 1e4 3.20%, 2e4 2.53%. Escape-time
percentiles of the escapes seen: 10% 105, 50% 288, 90% 1228, 99% 8778. The slow escapes (t > 3000) sit in two places:
the band between the island's two upper lobes, and the left flank of the lower lobe. Stable starts (bound at 1e4) not run
further: counted bound at 2e4.
- E1z2 (equal masses, level 20, 881,557 starts) finished 21:29 (main 19:13..21:25 + 4 min rerun of 9,404 to 1e4; my
  ETA of 20:35 was wrong: a mid-run count read the wrong number). reasons/region-E1z2-equal: escaped 20.3%, chaotic
  78.6% (+0.9% pink), stable 0.16%. In the zoom figure as the fourth equal-mass panel: both rows complete. Queue on
  X2-2-3-4 (resumed 21:29), then B-2-3-4.
- Final zoom figure for the paper (2026-12-07): FINAL=1 python slop/escape-run/paper_zoom_figure.py -> pictures/paper/zoom-figure.png (3770 x 1910, no row labels, rows 30 px apart). Palette switched to the paper's order (lightest blue, middle green, heaviest orange); the paper pictures already set it themselves.

### Mini-island near the 2:3:4 island (2026-12-07)

Request (the Mac agent through Steve): a Newton brake orbit at D (0.0912107151512, 0.0180702150350), period 21 maxima
of I (rest to rest 37.3576), stable by nudge and Floquet tests, about 0.005 outside island A, pale blue at level 15.
Wanted: the fates picture around it, much finer. Tools: dbox_points.py (lattice points in a D square), uniform_patch.jl
POINTS=, free_region.jl, exact_start.jl, minisland.sh, picture_minisland.py; output runs/masses-2-3-4/minisland/.
- Paper queue paused 21:48 (X2 at 1,638,677 starts; resumes from its file).
- Exact start in our engine: bound at 1e4, largest stretch 3.4e5 (as island starts); bound without derivatives too.
- Pilot +-0.0001 at level 20 (79,714 starts, spacing 7e-7 in D; 19 min main + 4 rerun + 4 free; 14.4 ms per start on
  8 threads, 1.7x the sweep's mean: twice as many starts bound at 1000): 95.2% chaotic then escaped, 4.1% escaped,
  0.72% chaotic bound at 2e4, 24 stable. Of the stable, 4 are the lattice points touching the orbit (D distance
  1.3e-7 .. 1.7e-6, one lattice row, largest stretch 4e5 .. 1.3e6 like the orbit); the other 20 are scattered (distance
  >= 3e-5, stretch 2e8 .. 3e9: sticky, near the limit). So a stable patch exists but is of order 1e-6 across.
- Queued (queue_minisland.sh, 22:25): deep +-5e-6 at level 24 (spacing 4.4e-8), then Steve's +-0.002 at level 18 (the
  context; the patch is below its spacing 2.9e-6), then the paper queue again.
- Deep zoom +-5e-6 at level 24 (51,012 starts, spacing 4.4e-8; 18 min main at 21 ms per start, 4 min free) finished
  23:01: a real mini-island. 555 stable starts (1.09%) form one thin needle through the orbit's start, about 8e-6 long
  and 3e-7 wide in D, tilted about 15 degrees from vertical (x up-left to down-right), ending inside the box; a few
  black specks continue its line beyond the bottom end. Around it: 96.9% chaotic then escaped, 0.76% chaotic bound at
  2e4, 1.2% escaped. pictures/minisland-deep-5e-6-L24.png. The context box +-0.002 at level 18 started 23:01:
  1,992,803 starts (more than estimated), about 10 h at tonight's rates.
- Machine speed (22:55): the 8 busy P-cores run at about 2.7 GHz (i7-12700KF; normal all-core boost about 4.7);
  power plan High performance, max state 100%; Windows performance limit flag 2, limit 95%. Cause not known
  (BIOS / IT power limit or cooling); about 40% slower than the chip can run.
- 23:20: the +-0.002 level-18 box stopped at 69,494 of 1,992,803 starts (Steve: "we don't need to run this better than
  we found here"; the deep zoom answers the question). Partial file kept. Paper queue restarted: X2-2-3-4 resumes from
  its file (1,638,677 of its starts), then its rerun, then B-2-3-4.
