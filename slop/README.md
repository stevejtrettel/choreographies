# slop

Experiments and one-off scripts. Anything goes: code here is not typechecked
or tested, and may break when `src/` changes. Generated files go to `output/`
(gitignored). When something here proves useful, move it into `src/`, `viz/`,
or `examples/` with tests.

**Pages** (one folder each, with an `index.html` and a `meta.json`):

```bash
npm run slop            # serves slop/ and lists its pages
```

- `live/`: known periodic orbits, the Šuvakov (vx, vy) plane, and the shape
  sphere (click a shape to launch a brake orbit).

**Node scripts:**

```bash
node slop/escape-map.ts [spacing] [--no-verify] [--trust=1e-7]
node slop/escape-map.ts --render     # redraw from the saved results
node slop/orbits.ts                  # step statistics + output/orbits.svg
node slop/import-ics.ts <downloads>  # raw downloads → data/ics/*.json
node slop/check-ics.ts [set-id …] [--tol=1e-14]   # closure of every orbit in data/ics/
```

- `escape-map.ts`: free-fall escape map → `output/escape-map.{png,html,json}`.
  Background and measurements: `docs/plans/regularization.md`.
- `orbits.ts`: DOP853 on three orbits, with the accepted steps drawn.
- `import-ics.ts`: converts the raw files listed at its top (fetched from the
  links in `docs/plans/data-sources.md`) into `data/ics/`, with cross-checks;
  fits θ for Janković's orbits and T, θ for Alex's Orbit.
- `check-ics.ts`: integrates one period of every orbit and reports closures by
  set (worst orbits, closest approach).
