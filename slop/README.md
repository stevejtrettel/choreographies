# slop

Experiments and one-off scripts. Anything goes: code here is not typechecked
or tested, and may break when `src/` changes. Generated files go to `output/`
(gitignored). Nothing outside `slop/` imports it. A piece leaves only when promoted:
reviewed and rewritten into `src/` or `compute/` with tests
([slop rule](../docs/decisions/2026-12-01-slop.md)).

**Pages** (one folder each, with an `index.html` and a `meta.json`):

```bash
npm run slop            # serves slop/ and lists its pages
```

- `section-viewer/`: the İ = 0 section survey of the 3–4–2 island (tori, frequencies, chaos);
  data from `slop/prototypes/section/survey.ts`.
- `live/`: known periodic orbits, the Šuvakov (vx, vy) plane, and the shape
  sphere (click a shape to launch a brake orbit).

**Escape-engine experiments** (`slop/escape-engine-experiments/`): the one-off scripts from
building the Julia escape engine (now `compute/`); see their README.

**Prototypes** (`slop/prototypes/`): slop versions of machinery that may move into
`src/` later, one folder per topic with a `NOTES.md`. See `slop/prototypes/README.md`.

**Node scripts:**

```bash
node slop/escape-map.ts [spacing] [--no-verify] [--trust=1e-7]
node slop/escape-map.ts --render     # redraw from the saved results
node slop/decay-map.ts --masses=3,4,2 --all-perms [--spacing=0.01] [--tmax=1000]  # decay-time maps, any masses (time in crossing times τ)
node slop/decay-map.ts --masses=3,4,2 --window=0.02,0,0.14,0.05 --spacing=0.001 --name=spot-342  # zoom: the stable island
node slop/brake-search.ts                         # periodic brake orbits in the 3–4–2 island (Newton) → output/brake-search/
node slop/orbits.ts                  # step statistics + output/orbits.svg
node slop/import-ics.ts <downloads>  # raw downloads → data/ics/*.json
node slop/check-ics.ts [set-id …] [--tol=1e-14]   # closure of every orbit in data/ics/
node slop/syzygy-census.ts [spacing] [--tmax=300] [--energy=-1]  # trusted syzygy words over the free-fall triangle
node slop/syzygy-census.ts --point=x,y            # one start: its trusted word and why it stops
node slop/syzygy-census.ts 0.01 --first=20 --validate  # only the first 20 syzygies; check against tol 1e-14
node slop/syzygy-census.ts 0.0025 --first=20 --exclude=0.2 --regularize  # through near-collisions (Levi-Civita); outputs …-reg.*
node slop/syzygy-words-map.ts [census-name]       # one map per prefix length 4, 6, …, N, each beginning its own color; hover lights up all its patches
node slop/refine-census.ts init <name> --spacing=h0 --levels=K [--window=x0,y0,x1,y1] [--letters=25]  # boundary-refined census (output/refine/<name>/)
node slop/refine-census.ts run <name> [--hours=4.5]   # resumable; status: … status <name>
node slop/refine-census.ts map <name> [--window=x0,y0,x1,y1]   # the page (a window: at full resolution)
```

- `escape-map.ts`: free-fall escape map → `output/escape-map.{png,html,json}`.
  Background and measurements: `docs/plans/regularization.md`.
- `orbits.ts`: DOP853 on three orbits, with the accepted steps drawn.
- `import-ics.ts`: converts the raw files listed at its top (fetched from the
  links in `docs/plans/data-sources.md`) into `data/ics/`, with cross-checks;
  fits θ for Janković's orbits and T, θ for Alex's Orbit.
- `check-ics.ts`: integrates one period of every orbit and reports closures by
  set (worst orbits, closest approach).
- `census-core.ts`: one census start (two integrations, the trust rules); used
  by `syzygy-census.ts` and `refine-census.ts`.
- `refine-census.ts` (+ `refine-store.ts`, `refine-map.ts`): coarse grid, then
  rounds of refinement where neighboring words differ, earliest differing letter
  first (plan: `docs/plans/deep-syzygy-census.md`). Saves every start as it goes
  (`output/refine/<name>/rounds/<n>/job-<j>.jsonl`); rerunning `run` resumes.
  Default trust rule "gap" (gap + near-miss, `docs/plans/syzygy-trust.md`). The
  page is a raster painted in Node (each start the square of its level), colored
  by word or by level; `--window` draws a window down to the finest level, and the
  page's "select a window" prints that command. Don't edit `census-core.ts`,
  `refine-census.ts`, `refine-store.ts` or `src/` during a run: each round's
  workers load them afresh.
- `census-tiles.ts survey:6 swirl:6`: map tiles for the census pages
  (`docs/plans/census-viewer.md`). Their pixels are word codes. Written to
  `data/census/` (committed; see its README), which vite serves at
  `/census/`; `name:z` caps a run's zoom; later names are drawn on
  top. The pages are `census-viewer/` here, and `examples/syzygy-orbits/`.
- `census-viewer/`: the deep-zoom viewer of the census (`viz/census-map.ts`):
  legend, hover card, highlight, and the view in the address.
- `syzygy-word-stats.ts <name> [--length=20]`: which words of a refined census
  occur: distinct beginnings per length against 3^n, factors and minimal missing
  factors, words using two letters. Writes `output/word-stats/<name>-<n>.json`.
- `syzygy-census.ts`: for each free-fall start (x, y), scaled to energy −1 (so
  (x, y) only picks the shape), the syzygy word for as long as we trust it: two integrations (tol 1e-10 and 1e-13) must agree on the
  word, stay within 1e-3 of each other, and decide every middle body by more
  than 10× their difference. Writes `output/syzygy-census.{json,html}` (two
  maps; hover for the word). Spacing 0.01 (3090 starts) takes about 15 s.
