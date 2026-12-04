# Plan: from a collection of experiments to a toolkit (2026-12-01)

**Goal.** A respectable, documented, easy-to-check toolkit for the N-body problem: two libraries,
`src/` (TypeScript, live computation) and `compute/` (Julia, offline and high-precision
computation), each with a stated scope, written-down conventions, and tests of mathematical
properties. Everything else in the repo is either a *consumer* of the libraries (examples, viz,
figures, scripts) or *unreviewed* (`slop/`).

**Status.** Plan. Rewritten 2026-12-01 after an audit of the first version (written right after
merging work from three machines), which was organized around the outputs that happened to exist
(figures, census tiles, escape pictures, data hosting) rather than around the toolkit. Those parts
are deferred (§5), not forgotten.

**How we work.**
- Each step is proposed in chat, approved or changed, done, and shown before the next is proposed.
- Each step is one commit (or a short series) that leaves `npm run check` passing.
- Moves are done with `git mv` and kept separate from edits, so history follows the files.
- During the refactor, work from one computer only. Pull before starting.

## 1. Principles

- **Two libraries.** `src/` is TypeScript: live, double precision, runs in the browser, a worker,
  Node and tests, with no DOM or Node APIs. `compute/` is Julia: long runs, precision beyond
  double (double-double, BigFloat), derivatives by Dual numbers, integrators generic over number
  types. They never call each other; they meet through files and through tests that make them
  agree.
- **Consumers stay outside.** `examples/`, `viz/`, `figures/`, `scripts/` use the libraries. They
  are not reorganized by this plan beyond what the library work forces.
- **Unreviewed code stays in `slop/`** ([slop rule](../decisions/2026-12-01-slop.md)). A piece
  leaves only when promoted: read with Steve, understood, rewritten to library standards.
- **Checked by mathematics.** Every numerical module is tested by properties that would catch a
  wrong answer (§3, step 4), not only by "it runs".
- **Decisions are binding.** Conventions in `docs/decisions/` apply to both libraries unless a
  decision says otherwise.

## 2. Where things stand (2026-12-01)

- **`src/`** (~3,600 lines): N-body model; DOP853 and RK4 steppers; events and sampling;
  Levi-Civita, Lemaître and switching regularizations; shape and syzygy coordinates; initial
  conditions; brake-orbit refinement; two Poincaré sections. 144 tests in 17 files;
  `src/sections/` has none. Decisions on conventions, raw indexing and the integrator interface.
- **`compute/`**, formerly `escape-engine/` (Julia 1.13, package `EscapeEngine`): a reusable core (number types,
  tableaus and DOP853, Vern9 and Taylor wrappers, Cartesian and Levi-Civita charts, the run loop,
  ForwardDiff) mixed with one study (start maps, escape detection, verdicts, labels, stretch,
  refinement, the runner). 404 fast tests plus a slow suite. Its 72 one-off experiment
  scripts (Julia, Python, shell, PowerShell) are now in `slop/escape-engine-experiments/`.
- **Consumers:** `examples/` (17 pages and a talk), `viz/`, `figures/` (paper figures), `scripts/`.
- **`slop/`**: experiments, some of them toolkit candidates (Floquet and variational equations,
  periodic-orbit Newton, sections, frequency analysis).
- **Baseline:** typecheck clean, 144/144 TS tests, 404/404 Julia fast tests.

**Set up a computer** (once):

```bash
git checkout main && git pull
npm install
juliaup add 1.13 && juliaup default 1.13
julia --project=compute -e 'using Pkg; Pkg.instantiate()'
julia --project=compute/studies/escape -e 'using Pkg; Pkg.instantiate()'
```

## 3. Steps

### 1. Safety net (small)

1. ✅ Decisions: [layout and arrows](../decisions/2026-12-01-layout-and-arrows.md),
   [the slop rule](../decisions/2026-12-01-slop.md), [data rules](../decisions/2026-12-01-data.md).
2. ✅ `npm run check`: typecheck (now including `scripts/`), TS tests, the Vite build (catches broken
   imports in pages), Julia tests. `npm run test:julia` on its own.
3. ✅ Import-arrow test (`test/layers.test.ts`): reads every TS import and enforces the arrows in the
   layout decision. Current violations are named exceptions, deleted as they are fixed.

### 2. Moves (small)

1. ✅ `escape-engine/` → `compute/` (folder only; the package is reorganized in step 3).
2. ✅ `compute/experiments/` → `slop/escape-engine-experiments/`, unsorted. Paths inside them
   that point at the package are fixed so they still run; nothing else.
3. ✅ `papersForFun/` removed from the tree (an unpublished co-authored draft; it stays in history).

### 3. The Julia core (medium to large)

The design is drafted in [`compute/README.md`](../../compute/README.md): requirements first, then
scope, interfaces, integrators, numbers, conventions, layout, open questions.

1. **Scope and interface, written first** (`compute/README.md`, then a decision record once
   reviewed). Requirements confirmed by Steve; open questions answered or scheduled.
2. **Taylor: the library with three documented changes** (T1–T3 in `compute/README.md` §4),
   measured on Kepler and on single three-body and Levi-Civita legs in three precisions. Open items
   are in `compute/README.md` §8, question 1. Our own Taylor is a later experiment in `slop/`.
3. (Step 3.3 ✅ 2026-12-02, parts 1–5: `ThreeBody` and `Escape` split; DOP853 removed; engine and model separated; one set of equations; Taylor changes T1–T3 with tests.) Make `compute/` the package `ThreeBody` (engine and three-body model in separate files) and
   separate it from its first use, the escape-map code
   (`compute/studies/escape/`, which depends on the library). Moves first, then edits.
   Removed: the home-rolled DOP853 (`dop853.jl`, `tableau.jl`, `data/dop853.txt`).
   `integrators/taylor.jl` rewritten to T1–T3, each with its test. `cartesian.jl` and
   `levicivita.jl` rewritten once in the fast path's restricted form, used by every integrator;
   the hand-written copies in `taylor.jl` deleted; fast path tested against general path. Tests split the same way.
4. (✅ 2026-12-02) One derivative type (ForwardDiff), after checking whether anything depends on the home-made
   `Dual`'s bit-identical values. (Nothing did; the escape tests that pinned one run's bits now test what
   is reproducible: compute/README.md §5.)
5. (✅ 2026-12-02) Results written by drivers go to `output/compute/`, not `../../output` relative paths.
   (Only the test logs wrote to a fixed place; they moved. The rule is in compute/README.md §7.)
6. (✅ 2026-12-02) **Cross-language tests:** TS integrates a few initial conditions and saves the states as a
   fixture; Julia reproduces them to a stated tolerance. They compare solutions, not algorithms.

### 4. Verification standard (medium)

1. (✅ 2026-12-02, [decision](../decisions/2026-12-02-verification-standard.md)) Write it down (a decision): what a numerical module must be tested for. Candidates:
   convergence order of integrators; conservation of energy, momentum and angular momentum;
   time reversibility; agreement between formulations (Cartesian vs regularized); known orbits
   (e.g. the figure-eight's period and symmetries); consistency of derivatives with finite
   differences; a stated tolerance for every comparison.
2. (✅ 2026-12-03, [audit](verification-audit.md)) Audit both libraries against it, module by module, and fill the gaps. Known gap:
   `src/sections/` (no tests).
3. (✅ 2026-12-03) Boundary fixes found on the way: `src/sections/` imports the `src/index.ts` barrel instead of
   the modules it uses; `free-fall-symmetry` and `sections` are not exported from `src/index.ts`;
   `viz/section/page.ts` imports `examples/page.css` (the stylesheet moves to `viz/`; named
   exception in the layer test until then).

### 5. Reading pass with Steve (ongoing)

Module by module through `src/` and the Julia core: what it computes, its conventions, whether its
tests convince. Consolidations found here are done here, for example the Anosova-domain geometry
(copied 3–5 times across `src/`, `viz/`, `figures/`, `examples/`) into one tested module in
`src/coords/` (✅ 2026-12-03: `src/coords/anosova.ts`; [reading-pass.md](reading-pass.md), decision 6).

### 6. Docs (small to medium)

1. Docs describe the toolkit: per library, what each module computes, its conventions, how it is
   verified. `README.md` and `docs/README.md` rewritten to match.
2. Plans that are logs of finished or superseded work → `docs/plans/archive/`, with one line each
   saying what superseded them. Dangling references fixed.
3. Decisions that live only in plans are recorded: the precision policy (when double is enough and
   when it is not), and the escape engine's tuned settings (with the escape study).

### 7. Promotions from `slop/` (as chosen)

One piece at a time, when Steve chooses: read together, rewritten into `src/` or `compute/` with
tests to the verification standard, the slop version deleted. Candidates: variational equations
and Floquet multipliers, periodic-orbit Newton, Poincaré sections, frequency analysis.

**Order.** 1 → 2 → 3 → 4, then 5–7 as ongoing work. Steps 3 and 4 may interleave (the Julia
audit is part of step 3's split).

## 4. Open questions

1. ~~The Julia library's name.~~ Decided: `ThreeBody`, engine and three-body model in separate files. Further Julia
   questions are in [`compute/README.md`](../../compute/README.md) §8.
2. **What belongs in each library?** Answered in step 3.1 for Julia; the same question for `src/`
   comes up in the reading pass.

## 5. Deferred

Revisited when a real need appears, not before:

- **Figure and drawing infrastructure:** a shared `draw/` layer, one palette module, figure-code
  deduplication, pixel baselines.
- **Data infrastructure:** `CHOREO_DATA` spaces, a shared library on Drive, GitHub Releases,
  Zenodo, a manifest and fetch script. The data rules decision already sets the essentials: nothing
  reads `output/`; big data stays out of git.
- **Offline TypeScript `tools/`:** nothing goes there until something is promoted from `slop/`.
- **Python:** the escape pictures' Python stays with the experiments in `slop/`.
- **Pages:** smoke tests and page helpers.
