# escape-run: the escape-run scripts, ported to the restructured packages

Copies of eight scripts from `slop/escape-engine-experiments/` (2026-12-06), changed only so that they run
against `ThreeBody` (`compute/`) and `Escape` (`compute/studies/escape/`) instead of the old `EscapeEngine`. Still
slop: not reviewed, not promoted (see the [slop rule](../../docs/decisions/2026-12-01-slop.md)). The originals
in `slop/escape-engine-experiments/` are left as they were.

Run from the repo root: `MASSES=2,3,4 julia -t 8 --project=compute/studies/escape slop/escape-run/<script>.jl ...`
(each script's header gives its arguments). Data still go to `output/escape-engine/runs/` (where the existing runs are).

Changes:
- all: `using EscapeEngine` -> `using ThreeBody, Escape`; `EscapeEngine.start_domain` -> `Escape.start_domain`.
- `brake_newton.jl`: `run_to` now takes the equations and the regularization (`PlainEquations(masses)`,
  `SwitchingLeviCivita()`, as the runner uses); `carried` is gone (`start_state(...; derivatives = true)` gives
  ForwardDiff numbers); `cartesian_rhs!` -> `plain_rhs!(dy, y, m, nothing)`; the monodromy's 12 derivative
  directions have their centre-of-mass shift removed (the new chart check refuses a start whose derivative parts
  move the centre of mass; the result is the same reduced monodromy with 4 exact zeros).

Checked 2026-12-06 against the old engine's data:
- `uniform_patch.jl`: a 17 x 17 level-15 patch of the 2:3:4 strip tile, 289 / 289 same verdict and body.
- `adaptive.jl` (base the old uniform level-15 file, 15 -> 17, 64 x 64 window): the same split cells (25 at
  level 15, 36 at level 16).
- `rerun_long.jl`: runs (2 starts).
- `brake_newton.jl`: Newton from H1 converges to tau 68.630736516909 (old 68.630736516901), |R| 1e-12; stable
  (one pair on the unit circle, -0.9967 +- 0.0806i).
- Not run: `island_zoom.jl`, `island_free.jl`, `brake_probe.jl` (same changes as the scripts above).
- Separately, 4,000 random pilot starts through the new runner: 3,997 same verdict and body; the 3 others at the
  stretch limit (brief, 2026-12-06 evening).
