# Plan: reorganize the repository by role (2026-12-01)

**Goal.** One layout in which every folder has a single role, the dependencies run one way, a fresh
clone runs every page, and work from several computers lands in known places. Work from three
machines was merged on 2026-12-01 (escape engine, paper figures, sections); this plan sorts it.

**Status.** Plan, agreed in outline. Open questions at the end; a default is given for each.

**How we work.** Each step is one commit (or a short series) that leaves typecheck, tests, build,
figures and the Julia tests passing. Moves are done with `git mv` and kept separate from edits, so
history follows the files. **While a phase is in progress, do not work on the repo from another
computer** — mass moves and edits elsewhere conflict badly. Pull before starting anything.

## 0. Start here (handoff, 2026-12-02)

**State.** `main` holds everything: the escape engine (merged from the `escape-engine` branch), the
paper figures (code only, squashed from `claude/peaceful-clarke-ib42cm`; PDFs are generated, not
committed), Playwright pinned as a dev dependency, and this plan. Both old branches are fully in
`main` and can be deleted. Typecheck is clean and all 144 tests pass. Nothing of Phases 0–6 is done.

**How this plan was made.** A read-only survey of the whole repo in four parts (TS core; `slop/`;
escape engine, `data/` and the small folders; `docs/`). Its findings are folded into the phases
below: the concrete violations, duplicates and stale docs are named where they are fixed.

**Set up a computer** (once):

```bash
git checkout main && git pull
npm install && npm run figures:setup      # packages; the browser that prints figure PDFs
julia --version                           # if missing: curl -fsSL https://install.julialang.org | sh
juliaup add 1.13 && juliaup default 1.13  # the escape engine is pinned to 1.13
julia --project=escape-engine -e 'using Pkg; Pkg.instantiate()'
```

**Baseline before Phase 0** — all should pass; note anything that does not:

```bash
npm run typecheck && npm test
npm run figures                                             # about 2 minutes
julia --project=escape-engine escape-engine/test/runtests.jl   # about 25 s
```

**Then:**
1. Answer the open questions (§4), or accept the defaults.
2. Optionally, the TS-vs-Julia benchmark on this computer, to add to escape-structures.md §6.1:
   `node slop/langbench/bench.ts dump 100 1`, `node slop/langbench/bench.ts run laptop`,
   `julia slop/langbench/bench.jl laptop`,
   `python slop/langbench/compare.py output/langbench/js-laptop.txt output/langbench/jl-laptop.txt`.
3. Phase 0. During the refactor, work from one computer only.

Cloud sessions cannot install Julia unless the environment allows `julialang-s3.julialang.org` and
`pkg.julialang.org`; Julia steps are best done on a computer that has it.

## 1. The model

Three kinds of computation, by *when* they run, not by language:

| Kind | Language | Runs | Folders |
|---|---|---|---|
| **Live** | TypeScript | in the browser, interactively | `src/`, `draw/`, `viz/`, `pages/` |
| **Offline** | Julia (preferred) or TypeScript | long runs that produce data | `compute/` (Julia), `tools/` (TS) |
| **Glue** | Python, small shell or TS | pictures from results, moving files, builds | `scripts/` |

**When offline work may be TypeScript.** Double-precision jobs that reuse the live code are fine in
TS, with the bonus that the data matches what a page computes (the census and the click-to-integrate
page agree). Julia is for what TS cannot do: precision beyond double (double-double, 48–64 digits),
derivatives by Dual numbers, one integrator generic over number types, and the heaviest runs. For
plain doubles Julia was measured 2.4–2.6× faster, bit-identical (escape-structures.md §6.1; re-run
on the laptop with `slop/langbench`).

**Images.** Two kinds of picture, each a pipeline:
- *fields*: values on a grid → coloring → pixel buffer → canvas (live) or PNG (static);
- *geometry*: objects → projection → paths → canvas/WebGL (live) or SVG → PDF (static).

The middle of both pipelines is pure math and is shared (`draw/`). The ends are not: live and static
renderers stay separate, with no universal renderer.

**Data.** Three kinds of file:

| Kind | Example | Git | Folder |
|---|---|---|---|
| Source data, hand-curated | `data/ics/`, shared constants | committed | `data/` |
| Published results: generated, but code needs them | census tiles, decay maps, section starts, art curves | small: committed; large: downloaded (manifest) | `data/` |
| Scratch results | pictures, figure PDFs, benchmarks, small runs | ignored | `output/` |
| Big data | raw runs, large datasets | outside git | `$CHOREO_DATA` (below) |

Rules: anything a page, figure or test needs is in `data/` (or fetched into it), so a fresh clone
runs. Nothing reads from `output/`; it can be deleted at any time. A result is *published* by copying
it from `output/` to `data/` (or uploading it, see Phase 4), with a line in that folder's README
saying which command made it.

**Large data lives outside git** (not Git LFS: its quota counts storage and every clone's download).
The 34 MB of census tiles already in history stay there; rewriting history is not worth it. Big data
moves through three layers, and no computer has to hold all of it:

| Layer | What | Where | Who sees it |
|---|---|---|---|
| **Machine** | raw output of runs on *this* computer | the computer's own data space, `$CHOREO_DATA/runs/` (internal or external disk) | that computer |
| **Library** | processed datasets, versioned, in one uniform layout | Google Drive shared folder `choreographies-data/`, streamed (files download only when opened) | you and collaborators |
| **Published** | what code and pages need; what accompanies a paper | GitHub Releases (≤ 2 GB per file, fetched by script); Zenodo for papers (a citable DOI) | anyone |

- **Each computer has one data space**, named by the environment variable `CHOREO_DATA` and set
  differently on each machine (a Drive folder, an external disk, or a local folder). Tools and Julia
  read and write big data only through it, never through hard-coded paths. Each machine writes its
  own raw runs under `$CHOREO_DATA/runs/<machine>/`, so machines never overwrite each other and no
  machine needs another's raw data.
- **Processing makes things uniform.** A raw run is processed into a dataset with a fixed layout,
  `<name>/v<k>/` with a `README.md` (what, made by which command from which runs) and a few large
  files (zips or binaries, not thousands of small files, which Drive syncs slowly). Datasets go to
  the library; raw runs stay on the machine that made them (backed up there or on an external disk).
- **The manifest**, `data/manifest.json`, lists every dataset: name, version, size, checksum, and
  where it lives (a Releases URL, or its path in the library). `npm run data:fetch <name>` downloads
  Releases datasets into `data/`; library datasets are found under `CHOREO_DATA`. A missing dataset
  gives a clear error naming where to get it.
- Each computer streams the library and marks *Available offline* only what it is working on.

## 2. The layout

```
src/        TS     math library, live computation (no DOM, no Node)
draw/       TS     pure drawing math: projections, color, fields → pixels, paths, SVG (no DOM, no Node)
viz/        TS     live renderers: canvas, WebGL/three.js, pan-zoom, workers (browser)
pages/      TS     web pages and the talk (was examples/)
figures/    TS     static figure scripts → output/figures/
tools/      TS     offline producers: census, decay, art, section starts, data fetch
test/       TS     tests

compute/    Julia  offline computation: core/ + one folder per study, own tests
scripts/    glue   Python (one requirements.txt), page builds, shell

data/       committed source data + published results; manifest for large ones
output/     ignored: everything generated
docs/       plans (by thread, plans/archive/), decisions
slop/       active experiments in any language; slop/archive/ for finished ones
```

**Arrows.** `draw → src`. `viz → draw, src`. `figures → draw, src`. `pages → viz, draw, src`.
`tools → src, draw`. Live (`viz`, `pages`) and static (`figures`) never import each other. Nothing
imports `slop/`. TypeScript and Julia meet only through files in `data/` and `output/`, whose
formats are written down. Shared constants (DOP853 coefficients, the color palette) live once, as
JSON in `data/constants/`, read by TS, Julia and Python.

## 3. Phases

### Phase 0 — Record and protect (small)

1. Decisions in `docs/decisions/`: the live/offline/glue model and the arrows; the data rules
   (data vs output, publishing, large data outside git); `examples/` → `pages/`.
2. One command for the safety net, `npm run check`: typecheck (now including `scripts/`), tests, build.
3. **A layer test** (`test/layers.test.ts`): read every import and assert the arrows above. The
   current violations go in as named exceptions, deleted as they are fixed.
4. **A page smoke test**: Playwright opens every page and fails on a console error or a missing
   file. The moves in Phase 1 break pages in ways typecheck does not see.
5. A baseline of the figure PNGs, to compare pixels after the `draw/` work (PDFs carry timestamps).

### Phase 1 — Moves only, no logic changes (medium)

1. `examples/` → `pages/`: vite.config, the gallery glob, `scripts/build-pages.ts`, the talk's
   iframe paths, README. Retire any page we no longer keep (question 8).
2. **`slop/` sorted.**
   - *Graduate to `tools/`:* the census pipeline (`census-core`, `refine-*`, `census-tiles`,
     `syzygy-word-stats`), `decay-map`, `art-curves`/`art-svg`, `import-ics`/`check-ics`, `png`, and
     the section-start surveys from `prototypes/section` and `prototypes/eight-section`. Update the
     "run node slop/…" messages in `viz/` and the routes in `vite.config.ts`.
   - *Archive to `slop/archive/`:* the TS escape line (`escape-*`, `pick-close`, `.ps1`, `.cjs`),
     `julia/` (after Phase 2 takes what it needs), `trust/`, `stretch/`, `escape/`, `langbench/`
     (frozen benchmark), `escape-relief*`, `syzygy-census`, `syzygy-words-map`, `brake-search`,
     `orbits`, `section-viewer` (question 10), `prototypes/{section-demo,eight-demo,brake-movie,
     global-check,island-volume}`.
   - *Stay active:* `prototypes/{periodic-newton,mass-survey,floquet}`, `live/`, `census-viewer/`.
   - Rewrite `slop/README.md` and `slop/prototypes/README.md` to match.
3. `escape-engine/` → `compute/` (folder only; the package is reorganized in Phase 2). Its Python →
   `scripts/escape/`, with `scripts/requirements.txt` (numpy, pillow). Answered one-off probes and
   dated queue scripts → `slop/archive/escape-engine-experiments/`; reusable drivers →
   `compute/studies/escape/`. `__pycache__/` to `.gitignore`.
4. `figures/out/` → `output/figures/`.
5. `papersForFun/` as decided (question 4).

### Phase 2 — The Julia project (medium; needs Julia to run the tests)

1. Split `compute/src/` into `core/` (numbers and Dual, tableau and DOP853, Cartesian and
   Levi-Civita charts, run, integrator wrappers) and `escape/` (startmap, escape, verdict, labels,
   stretch, refine, runner). Package renamed (question 7); tests split the same way.
2. Bring the Taylor reference from `slop/julia/bench.jl` into `compute/` with its packages in
   `Project.toml`, so nothing in `compute/` reads `slop/`.
3. Results go to `$CHOREO_DATA/runs/<machine>/` (Phase 4) instead of `../../output`; small results to `output/compute/`.
4. DOP853 coefficients from `data/constants/dop853.json`, written once by the TS generator and read
   by both; delete the hand-copied `dop853.txt`.
5. **Cross-language test:** TS integrates a few initial conditions and saves the states as a fixture;
   a Julia test reproduces them to a tolerance. The two implementations are intentional; this keeps
   them honest.
6. `compute/README.md`: what it is, how to install (Julia 1.13 via juliaup, `Pkg.instantiate`), run
   the tests, and add a study.

### Phase 3 — `draw/` and shared math (medium to large)

1. **Anosova geometry into `src/coords/anosova.ts`** (it is math, not drawing): the domain test, the
   height √3/2, shape ↔ plane, folding a triangle into the domain. Tests. Replace the 3–5 copies in
   `figures/lib/shape-disc.ts`, `viz/census-sphere.ts`, `src/ics/free-fall-symmetry.ts`,
   `pages/free-fall`, `pages/integrator-comparison`, `figures/lib/census.ts`.
2. **`draw/` created**, typechecked like `src/` (no DOM, no Node). Moved in from `figures/lib`:
   `shape-disc`, `sphere`, `raster`, `word-color`, the pure part of `word-map`, the SVG builder and
   the orbit → Bézier paths (their file writing stays in `figures/`). From `viz/`: `census-coloring`.
3. **One color module:** the palette from `data/constants/palette.json`; `hex`/`css`/`oklch` once;
   one code-index ↔ paper-name map for bodies (question 1). Python's `palette.py` reads the same JSON.
4. **Census format decoded once** (`src/formats/census.ts`, pure), with thin loaders: fetch in
   `viz/`, file reads in `figures/` and `tools/`.
5. `figures/` and `viz/` switched over; duplicates deleted; figure PNGs compared with the baseline.

### Phase 4 — Data (medium)

1. `data/README.md`: every folder, the command that made it, the code that reads it.
2. `CHOREO_DATA`: one small module each in TS (`tools/`) and Julia (`compute/core/`) that resolves
   the data space, the machine's run folder and a dataset by name, with a clear error when it is
   unset or a dataset is missing. Tools and Julia drivers switched from `output/…` paths for big
   data to it. Set it up on each computer (documented in `data/README.md`).
3. The library: create `choreographies-data/` on Google Drive with the `<name>/v<k>/` layout; the
   census raw runs (about 1.5 GB, on one machine) are its first dataset.
4. `data/manifest.json` and `tools/fetch-data.ts` (`npm run data:fetch`), with checksums.
5. Census tiles to a GitHub Release, removed from the tree (not from history), fetched on demand.
6. Section starts and art curves published the same way, so `build:pages`, both section pages and
   syzygy-art work from a fresh clone.
7. `vite.config.ts` data routes cleaned up: one table, no slop-only routes in the default mode.
8. `census/stats/` (read by nothing): keep as documentation in the census README, or drop.

### Phase 5 — Boundaries and page helpers (small, then optional medium)

1. `pages/page.css` → `viz/`; `twin-check.ts` → `viz/` (its pure part to `src/`); export
   `free-fall-symmetry` and `sections` from `src/index.ts`; `src/sections` stop importing the barrel.
   Delete the matching exceptions from the layer test.
2. Tests for `src/sections/` (nothing tests them now).
3. *Optional:* one helper each for URL parameters, loading initial-condition sets (tests, figures,
   pages), and setting up a run (system, stepper, detector); split `regularization/main.ts`; merge
   `regularization/compare.ts` with `twin-check`.

### Phase 6 — Docs (small to medium)

1. `docs/README.md` rebuilt, grouped by thread (foundations; syzygy census and trust; pictures and
   art; escape; sections and islands; figures and paper; this refactor), each status checked against
   the code, with the 13 unlisted plans added.
2. Superseded plans to `docs/plans/archive/` with a "superseded by" line: regularization,
   escape-census, escape-maps, escape-wedge, escape-strips, integrator-build, newton-poincare (or
   mark it as the explainer it is), deep-syzygy-census.
3. The six escape-engine documents → `compute/README.md` (what is built), one spec (Part I with the
   errata folded in), one log; audit and drafts archived; Windows temp paths removed.
4. Dangling references fixed (`escape-strips-refine.md`, `slop/deep-census/*`, `slop/escape-core.ts`,
   `slop/escape-sphere-plot.ts`).
5. Decisions recorded that so far live only in plans: precision policy (replaces "doubles
   everywhere"), whether the conventions decisions apply to Julia, the escape engine's tuned settings.
6. Top-level `README.md` and `plans/plan.md` brought in line with the layout.

**Order.** 0 → 1 → 2 → 3 → 4 → 5 → 6, except that the Phase 6 decisions can be written at any time.
Phase 2 can run beside Phase 3 since they touch different languages.

## 4. Open questions (with the default if unanswered)

1. **Body colors.** The website colors body 0 blue; the figures color it orange, because they color
   by the paper's names (`PAPER_NAME = [2, 3, 1]`). Intended? *Default: one palette keyed by paper
   name, used everywhere, so a body has one color on the page and in the paper.*
2. **Archive or delete finished experiments?** *Default: `slop/archive/`, as escape-engine.md asks.*
3. ~~escape-engine its own repo?~~ Decided: it becomes `compute/`, the general Julia project, here.
4. **`papersForFun/`** holds an unpublished co-authored draft. *Default: remove it from the repo
   (it stays in history); keep drafts outside or in a private folder.*
5. **Python's role.** *Default: quick looks and the escape pictures; final paper figures from TS.*
6. **"Export this view as a figure" from live pages?** *Default: shape `draw/` so it is possible;
   do not build it yet.*
7. **Julia package name.** *Default: `Choreographies`.*
8. **Pages to retire.** All 17 are kept by default; the talk embeds 12. Name any to drop.
9. **Julia in the cloud session.** Its download hosts are blocked here. *Default: allow
   `julialang-s3.julialang.org` and `pkg.julialang.org` for this environment, so Phase 2 is tested
   where it is written; otherwise its tests run on the laptop before merging.*
10. **`slop/section-viewer`** (stored tori, local): still used? *Default: archive.*
