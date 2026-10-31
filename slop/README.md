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
```

- `escape-map.ts`: free-fall escape map → `output/escape-map.{png,html,json}`.
  Background and measurements: `docs/plans/regularization.md`.
- `orbits.ts`: DOP853 on three orbits, with the accepted steps drawn.
