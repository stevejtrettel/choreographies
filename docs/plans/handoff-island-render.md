# Handoff: a high-resolution render of the 2:3:4 island (one night, a borrowed computer)

For the Claude on the borrowed machine. Read this whole file first, then do the steps in order.
Steve is not on this machine; he gets back only what is sent to him (Google Drive), so the
deliverable is a set of files of a sensible size, described at the end.

## What this is

The paper studies three-body **brake orbits**: three bodies dropped from rest. For masses 2, 3, 4
there is a small **island of stability**: starts near one collinear periodic orbit, P, never
escape. Inside the island most orbits lie on invariant tori (quasi-periodic), threaded by thin
resonance zones. The figure colours each start of the island by its **frequency drift** (dark =
torus, bright = resonance or chaos, grey = escaped). The current figure is too coarse for print;
tonight's run makes it finer.

Everything needed is in the repo:

- `slop/prototypes/section/core.ts`: `sectionRun(x, y, crossings)` integrates one start (the
  section İ = 0, regularized integrator, escape when the system grows 20× its starting size).
- `slop/prototypes/section/frequency.ts`: `analyze(points)` gives `nuIn`, `nuTr` (the two main
  frequencies), `ampIn`, `ampTr`, and `diffusion` = log₁₀ of the largest change in the frequencies
  between the first and second halves of the run (the drift).
- `slop/prototypes/section/survey.ts`: the parallel, resumable survey runner (worker threads,
  appends one JSON line per finished start to `results.jsonl`). Notes: `slop/prototypes/section/NOTES.md` §7.
- `figures/kam-island.ts --drift`: the figure (run on Steve's machine; not needed here).
- Background on the choices below: `docs/plans/island-drift-fine-run.md`.

**Change nothing in the dynamics or the analysis**: not `sectionRun`, its tolerance, its escape
rule, nor `analyze`. Only the list of starts, the output fields, and the run length change.

## Step 1: check that this machine reproduces the old numbers (~10 min)

Run these starts with `sectionRun(x, y, 10000)` and `analyze`, and compare with the old survey's
values (10 000 crossings, Nov 21):

| start | x | y | old outcome | nuIn | nuTr | drift |
|---|---|---|---|---|---|---|
| H1 | 0.077307467 | 0.014290221 | bound | 0.142857143 | 0.071428571 | −10.03 |
| H2 | 0.085541127 | 0.002711297 | bound | 0.312500000 | 0.125000000 | −10.90 |
| torus | 0.0735 | 0.012 | bound | 0.315635669 | 0.076594993 | −9.87 |
| torus | 0.079 | 0.00575 | bound | 0.311762456 | 0.074223465 | −9.96 |
| torus | 0.076 | 0.01725 | bound | 0.323965583 | 0.071543210 | −9.19 |
| resonance | 0.073 | 0.016 | bound | 0.320327141 | 0.076990033 | −4.98 |
| resonance | 0.06675 | 0.01075 | bound | 0.313264943 | 0.104236980 | −3.41 |
| resonance | 0.08125 | 0.02025 | bound | 0.336548539 | 0.071163855 | −4.47 |
| escape | 0.0685 | 0.028 | escape at crossing 44 | | | |
| escape | 0.08725 | 0.01675 | escape at crossing 51 | | | |
| escape | 0.08875 | 0.03 | escape at crossing 44 | | | |

Pass: the bound starts stay bound, nuIn and nuTr agree to ~1e-7, the drift within a few tenths
(drifts below about −9 may differ more: that is rounding, not a problem); the escapes escape (the
crossing may differ by a little: chaos). **If the frequencies do not agree, stop**, write down what
differs, and send that to Steve instead of running.

Also time one bound start at 2000 crossings: that, times the counts below, is the night's budget.

## Step 2: the run

**Settings**: 2000 crossings per start (not 10 000; this was calibrated: a start that reads as a
torus at 2000 crossings is a torus at 10 000 too). Workers: all cores but one or two.

**Where**: the box x ∈ [0.062, 0.090], y ∈ (0, 0.042]. This is the island plus a margin; the grey
part is cheap (escapes take a fraction of a second).

**In passes, coarse to fine**, so that whatever time is left, there is a complete picture:

| pass | lattice | new starts | name |
|---|---|---|---|
| 1 | h = 1.25e-4: x = 0.062 + i·h (i = 0 … 224), y = j·h (j = 1 … 336) | 75 600 | `pass1` |
| 2 | h = 6.25e-5: the points of that lattice not in pass 1 | ~227 000 | `pass2` |
| 3 | h = 3.125e-5: the points not in passes 1–2 | ~904 000 | `pass3` |

Finish a pass before starting the next. Each pass its own output folder
(`output/section/survey/render-pass1/` etc.) so each can be sent on its own. Store x and y exactly
as the lattice gives them (rounded to 9 decimals), and the lattice indices (i, j at that pass's h):
later passes and Steve's figure find neighbours by them.

Rough cost on Steve's Mac: ~3 s per bound start at 2000 crossings, ~0.3 s per escape, ~40 % of the
box bound: pass 1 ≈ 30 core-hours, pass 2 ≈ 90, pass 3 ≈ 350. Measure this machine's speed in step 1
and say which passes fit the night. Pass 3 is a bonus.

**Code**: `survey.ts` builds its start list in `makeStarts` with fixed windows. Add an option for
the box and the pass (e.g. `--box=0.062,0.090,0,0.042 --pass=1`), or write a small runner beside it
that reuses its worker. Keep it resumable (the existing runner already is: it skips ids already in
`results.jsonl`).

**Output fields**, one JSON line per start (the old `Summary` plus four):

- the old: `id, phase, x, y, crossings, stopped, seconds, nuIn, nuTr, ampIn, ampTr, diffusion, minSpeed, minSpeedAt`
- `i, j`: the lattice indices at the pass's spacing;
- `escaper`: for an escape, which body is far (0 = mass 3 at (−½, 0), 1 = mass 4 at (½, 0), 2 = mass 2,
  the one started at (x, y)), else null. Add it in the escape test of the integration loop (the body
  farthest from the centre of mass when the escape fires);
- `diffusion1000`: `analyze` on the first 1001 crossings only (a free check of how settled the drift
  is), null if fewer.

**Saved orbits**: turn the default saving off (it would be gigabytes). Instead, in pass 1 only, save
the crossings of every start with i and j both multiples of 8 (~1200 orbits × 32 KB ≈ 40 MB), as
`orbits/<id>.bin` (Float32 x′, y′, ẋ′, ẏ′ per crossing, as survey.ts writes them).

## What to send Steve (Google Drive)

Per finished pass, one zip: `results.jsonl` + `config.json` (+ for pass 1, the `orbits/` folder).
Sizes, roughly: pass 1 ~25 MB of text (zip ~6 MB, plus ~40 MB of orbits), pass 2 ~70 MB (zip ~15 MB),
pass 3 ~280 MB (zip ~60 MB). A partly finished pass is still worth sending: say how far it got.

Also a short `README.txt`: the machine (cores, speed per bound start), the step-1 comparison table
as measured, which passes finished, the exact command lines, the repo commit, and anything changed
in the code (a diff).

Don't push to the repo; the data goes by Drive. Code changes can go in the README as a diff.
