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
node slop/syzygy-census.ts [spacing] [--tmax=300] [--energy=-1]  # trusted syzygy words over the free-fall triangle
node slop/syzygy-census.ts --point=x,y            # one start: its trusted word and why it stops
node slop/syzygy-census.ts 0.01 --first=20 --validate  # only the first 20 syzygies; check against tol 1e-14
```

- `escape-map.ts`: free-fall escape map → `output/escape-map.{png,html,json}`.
  Background and measurements: `docs/plans/regularization.md`.
- `orbits.ts`: DOP853 on three orbits, with the accepted steps drawn.
- `import-ics.ts`: converts the raw files listed at its top (fetched from the
  links in `docs/plans/data-sources.md`) into `data/ics/`, with cross-checks;
  fits θ for Janković's orbits and T, θ for Alex's Orbit.
- `check-ics.ts`: integrates one period of every orbit and reports closures by
  set (worst orbits, closest approach).
- `syzygy-census.ts`: for each free-fall start (x, y), scaled to energy −1 (so
  (x, y) only picks the shape), the syzygy word for as long as we trust it: two integrations (tol 1e-10 and 1e-13) must agree on the
  word, stay within 1e-3 of each other, and decide every middle body by more
  than 10× their difference. Writes `output/syzygy-census.{json,html}` (two
  maps; hover for the word). Spacing 0.01 (3090 starts) takes about 15 s.
