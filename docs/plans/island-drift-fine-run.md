# The island at higher resolution (for the other computer)

The paper's island figure (`node figures/kam-island.ts --drift`, output `kam-island-drift`) colours
each surviving brake start of the 2:3:4 island by its **frequency drift**: log₁₀ of the largest
change in the two frequencies ν_in, ν_tr between the first and second halves of the run. Dark
(≲ −7) are tori, the quasi-periodic brake orbits; bright are resonances and chaos; grey, a body
escaped. It is drawn from the Nov 21 survey `island` (`slop/prototypes/section/survey.ts`; notes in
`slop/prototypes/section/NOTES.md` §7): 10 000 crossings per start, finest spacing 2.5e-4, too
coarse for print. We want it finer, and cheaper than 10 000 crossings everywhere (that would be
~500 core-hours at spacing 6.25e-5: survivors cost 15 s each, escapes 0.3 s).

Three steps; step 1 is done (below). N and h are Steve's choice.

## What you have

- The repo (all the code). Change nothing in the dynamics or the analysis: `sectionRun`
  (`core.ts`), `analyze` (`frequency.ts`), 10 000 crossings as the reference length.
- From the Mac, `island-survey.zip`: `island/results.jsonl` (24 083 finished starts),
  `island/config.json`, `island/run.log`. Unzip to `output/section/survey/island/`.
- Possibly also the old orbits (`island/orbits/*.bin`, 1.1 GB, every crossing of each start with
  ≥ 50 crossings, Float32 [x′, y′, ẋ′, ẏ′]), if Steve sends them. See step 1.

## Step 1: how many crossings are enough? (done on the Mac, 2026-12-05)

`slop/prototypes/section/calibrate.ts` reran `analyze` on the first N crossings of every saved
orbit of `island` (grid and fine starts) and compared with the full 10 000. (The saved crossings
are Float32; that changes the full-length drift only below −10, where every start is a torus.)
Verdicts: torus < −7, borderline −7 … −5, chaos ≥ −5, or escaped before 10 000. Starts bound at N:

| N | torus at N | of those, chaos or escaped at 10 000 | borderline at 10 000 | not torus at N |
|---|---|---|---|---|
| 1000 | 2456 | 0 | 19 | 63 % |
| 2000 | 3368 | 0 | 26 | 48 % |
| 3000 | 3777 | 1 | 33 | 41 % |
| 5000 | 4218 | 0 | 31 | 33 % |

**A torus at N is a torus at 10 000** (1 exception in ~14 000). The errors all go the other way:
short runs call real tori borderline or chaos (false chaos), which widens the resonance threads,
and the sticky orbits that escape later read as chaos at N, never as tori. The pictures at
N = 1000, 2000, 5000 beside 10 000: `node figures/kam-island.ts --drift
--results=<survey>/calibrate/results-<N>.jsonl --name=<N>`.

Still do the **reproducibility check** before step 2: rerun ~30 old starts (H1, H2, tori, resonance
zone, escapes) to 10 000 and confirm ν_in, ν_tr agree with the old `results.jsonl` to ~1e-7 and the
drift within a few tenths (escapes must still escape; the crossing may differ). If not, stop and
report.

## Step 2: the fine run (Steve's choice: N = 2000 crossings, h = 6.25e-5)

Steve wants a high-resolution picture, at 2000 crossings per start.

- One phase, `dense`: x = 0.062 + i·h up to 0.090, y = j·h (j ≥ 1) up to 0.042, **h = 6.25e-5**
  (449 × 672 ≈ 300 000 starts). This box is the island plus a margin; the grey margin is cheap.
- **`--crossings=2000`** for every start. Run all of them, the old starts included: the old results
  are at 10 000 crossings, and mixing the two lengths would make a speckle of darker pixels.
- `survey.ts` builds a fixed start list (`makeStarts`); add an option for this, e.g.
  `--box=0.062,0.090,0,0.042 --spacing=6.25e-5`, making the single `dense` phase. Keep
  `results.jsonl`'s format: the figure reads `phase, x, y, crossings, stopped, diffusion`.
- Saving orbits: 2000 crossings × 16 bytes ≈ 32 KB per survivor, ~4 GB in all. Turn it off unless
  disk is plentiful; the figure does not need them.
- Cost: ~110 core-hours (3 s per survivor, ~0.3 s per escape). Resumable: rerun the same command
  to continue.

## Later: going finer (not now)

The lattice is built to be refined. Halving h (3.125e-5, then 1.5625e-5, …) keeps every existing
start, so a finer pass only adds the new points in between, at the same 2000 crossings. Either:

- **uniformly**: all the in-between points of the box (3× the existing count per halving), or
- **adaptively**: only the cells where the picture changes: a new point is run only if its existing
  neighbours disagree (one survives and one escapes, or their drifts differ by more than ~1), which
  is the resonance threads and the island's edges; the flat dark interior is skipped.

So step 2's results must keep exact lattice coordinates (x, y as 0.062 + i·h, j·h, rounded to
9 decimals) so later passes can find their neighbours.

## Step 3: the doubtful starts to 10 000

Only if Steve wants the picture as at 10 000 (not needed if the N picture is the one used): rerun
to the full 10 000 crossings every start of step 2 that is not a torus at N (drift ≥ −7 at N). By
step 1, the tori at N need no rerun. Replace their lines in `results.jsonl` (mark them, e.g. `"rerun": true`).

## Rough costs (15 s per survivor at 10 000 crossings, scaling with N; ~40 % of the box survives)

| h | lattice points | all at 10 000 | N = 2000 only | N = 2000 + step 3 |
|---|---|---|---|---|
| 1.25e-4 | ~75 000 | ~130 | ~30 | ~75 |
| 6.25e-5 | ~300 000 | ~500 | ~110 | ~290 |

## What to send back

After step 2: the new `results.jsonl` (~300 000 lines, ~70 MB; zipped ~15 MB) and `config.json`.
