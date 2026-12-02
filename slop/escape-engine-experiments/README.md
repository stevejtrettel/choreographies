# escape-engine experiments

One-off scripts written while building the escape engine (Julia, Python, shell, one PowerShell
script): integrator comparisons, settings and rule checks, adaptive and zoom runs, pictures, replays.
Moved here unsorted from `escape-engine/experiments/` on 2026-12-01, when the package became
`compute/`. Not reviewed; see the [slop rule](../../docs/decisions/2026-12-01-slop.md).

Only paths were changed in the move. Nothing was rerun to check that it still works.

**Running.** From the repo root, against the package in `compute/`:

```bash
julia --project=compute slop/escape-engine-experiments/<script>.jl ...
bash slop/escape-engine-experiments/<script>.sh ...     # each script's header gives its arguments
python slop/escape-engine-experiments/<script>.py ...   # needs numpy and pillow
```

Results go to `output/escape-engine/` (`experiments/`, `runs/`, `pictures/`), as before.

**History.** What these scripts found is written up in `docs/plans/escape-engine-*.md`, mainly
the brief.
