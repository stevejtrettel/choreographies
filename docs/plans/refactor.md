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

1. **Scope and interface, written first** (`compute/README.md` and a decision): which objects and
   algorithms the core provides (systems, charts/regularizations, integrators, number types,
   events, derivatives), what each takes and returns, and how the conventions decisions (signs,
   layouts) apply in Julia. Reviewed with Steve before code moves.
   **Numerical integration is the centre of this.** Three generations sit side by side today
   (surveyed 2026-12-01, not yet analysed):
   - home-rolled: `tableau.jl` + `dop853.jl` (DOP853 generic over number types, coefficients from
     `data/dop853.txt`), with its own `Dual` type in `numbers.jl`; retired as a candidate but still
     in the package and tested;
   - library: `integrators/common.jl` wraps any SciML algorithm as a method for the run loop;
     `vern9.jl` (Vern9, chosen for double) and `taylor.jl` (TaylorIntegration, chosen for
     double-double), with ForwardDiff duals (`forwarddiff.jl`) carrying derivatives;
   - modified: `taylor.jl` patches three internals of TaylorIntegration (first step, exact
     stepping in double-double, step length with duals);
   - candidates compared along the way live in the experiments (`adapters.jl`: DP8, Feagin, …).
   The run loop's method interface (`run.jl`: `open_leg`, `advance!`, `elapsed`, `current`,
   `flow`) and regularization interface (`regularization.jl`) look like the right seams. To
   decide: one integrator interface; whether the home-rolled DOP853 stays (e.g. as the reference
   matching TS for the cross-language test) or goes; one derivative type instead of two; the
   Taylor patches isolated and tested against the package version they assume.
2. Split the package into the core and the escape study, the study depending on the core and not
   the other way. Package renamed (default: `Choreographies`). Tests split the same way.
3. Results written by drivers go to `output/compute/`, not `../../output` relative paths.
4. DOP853 coefficients checked in Julia against the order conditions, as `src/` already does,
   instead of a hand-copied `dop853.txt`.
5. **Cross-language tests:** TS integrates a few initial conditions and saves the states as a
   fixture; Julia reproduces them to a stated tolerance. Same for any algorithm that exists in both.

### 4. Verification standard (medium)

1. Write it down (a decision): what a numerical module must be tested for. Candidates:
   convergence order of integrators; conservation of energy, momentum and angular momentum;
   time reversibility; agreement between formulations (Cartesian vs regularized); known orbits
   (e.g. the figure-eight's period and symmetries); consistency of derivatives with finite
   differences; a stated tolerance for every comparison.
2. Audit both libraries against it, module by module, and fill the gaps. Known gap:
   `src/sections/` (no tests).
3. Boundary fixes found on the way: `src/sections/` imports the `src/index.ts` barrel instead of
   the modules it uses; `free-fall-symmetry` and `sections` are not exported from `src/index.ts`;
   `viz/section/page.ts` imports `examples/page.css` (the stylesheet moves to `viz/`; named
   exception in the layer test until then).

### 5. Reading pass with Steve (ongoing)

Module by module through `src/` and the Julia core: what it computes, its conventions, whether its
tests convince. Consolidations found here are done here, for example the Anosova-domain geometry
(copied 3–5 times across `src/`, `viz/`, `figures/`, `examples/`) into one tested module in
`src/coords/`.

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

1. **Julia package name.** *Default: `Choreographies`.*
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
