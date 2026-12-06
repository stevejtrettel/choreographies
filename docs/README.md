# docs

- `plans/` are exploratory notes and may change.
- `decisions/` are dated and binding: code follows them.

## Plans

| Document | What it is | Status |
|---|---|---|
| [refactor.md](plans/refactor.md) | Reorganize the repository by role: live (TS) / offline (Julia, TS) / glue (Python); src, draw, viz, pages, figures, tools, compute; data vs output, large data outside git; phases 0–6 | **plan, agreed in outline** |
| [above-computation.md](plans/above-computation.md) | The layer above computation: what directs runs of many orbits, running overnight, testing small conjectures, and cleaning, packing and drawing the results. What exists (measured), requirements, proposed pieces, trials to run first | **draft for Steve** (2026-12-03) |
| [plan.md](plans/plan.md) | Overall plan: principles, architecture, modules, milestones | **current** |
| [papers.md](plans/papers.md) | The target papers (brake orbits and syzygies; Jacobi–Maupertuis diameter) and what they need from the code | current |
| [literature.md](plans/literature.md) | Literature sweep: formulas, algorithms, reference values for tests | reference |
| [shape-sphere.md](plans/shape-sphere.md) | Shape sphere coordinates and brake initial conditions | implemented (`src/coords/shape.ts`, `src/ics/brake.ts`) |
| [dop853.md](plans/dop853.md) | DOP853 specification, following Hairer | implemented (`src/integrate/dop853.ts`) |
| [integrator-build.md](plans/integrator-build.md) | Step-by-step build plan for the integrator | done; kept as a record |
| [symmetry.md](plans/symmetry.md) | Symmetry groups on loop space; the figure-eight's D6 | draft (the data format is provisional) |
| [newton-poincare.md](plans/newton-poincare.md) | Explainer: refining periodic orbits by Newton on a Poincaré (syzygy) return map; symmetries, reduction, sources | draft, no code yet |
| [data-sources.md](plans/data-sources.md) | Published three-body periodic orbits and choreographies: where the initial conditions are, their formats, and our closure checks | reference |
| [pullback-regularization.md](plans/pullback-regularization.md) | Explainer: regularization as pulling the ODE back to a space where it is smooth; radial Kepler, Levi-Civita, Lemaître / Moeckel–Montgomery | in progress (§1–7 written; §6–7 implemented in `src/regularize/lemaitre.ts`) |
| [regularization.md](plans/regularization.md) | Collision regularization (Moeckel–Montgomery, from the Mathematica notebook) and escape-map measurements | deferred |
| [deep-syzygy-census.md](plans/deep-syzygy-census.md) | Plan for a 40-letter syzygy census at fine resolution: two-formulation trust protocol, staged sampling, resumable batches, zoomable viewer | refinement built (`slop/refine-census.ts`); trust protocol v2 not yet |
| [syzygy-trust.md](plans/syzygy-trust.md) | When a syzygy letter can be trusted: replacing the position-error rule by the error of the deciding gap at matching syzygies (fixes the near-collision bands); a near-miss rule for whether a syzygy happens at all | gap rule implemented (`--trust=gap`), tested; near-miss rule proposed |
| [census-viewer.md](plans/census-viewer.md) | A deep-zoom map of all census data: map tiles whose pixels are word codes, coloured in the page by any number of letters. The viewer (slop/census-viewer) and the click-to-integrate page (examples/syzygy-orbits) share viz/census-map.ts | built |
| [escape-census.md](plans/escape-census.md) | Escape census: a certificate that a body escapes for good (forward-invariant region, with margins), trusted by two formulations; what limits how long a run can be trusted, and the integrator setup for long ejections | proposal |
| [escape-maps.md](plans/escape-maps.md) | Escape maps for several mass ratios on the shape-sphere hemisphere: double screening, double-double for grey starts, validation, and the overnight budget | stopped 2026-11-18; data kept |
| [escape-wedge.md](plans/escape-wedge.md) | Equal-mass escape map of one fundamental domain at 1024: grid, exit rules, validation, benchmark of integrators, gated steps | draft for review |
| [two-formulation-trust.md](plans/two-formulation-trust.md) | How far a live orbit's word can be trusted: compare switching Levi-Civita and Lemaître at 1e-13 letter by letter with the census rules (the 1e-10/1e-13 check stops at the cheap run's horizon, 40–60 letters); a reusable TrustedWord in src/ and a worker for the orbit page | proposal |

## Decisions

| Decision | Summary |
|---|---|
| [raw indexing](decisions/2026-10-30-raw-indexing.md) | Flat `Float64Array`s with index arithmetic; positions `[x0, y0, x1, y1, …]` |
| [conventions and objects](decisions/2026-10-30-conventions-and-objects.md) | Montgomery's signs (`U > 0`, `L = K + U`, `H = K − U`); descriptive names; mathematical things are objects |
| [integrator interface](decisions/2026-10-30-integrator-interface.md) | `OdeSystem`, `Stepper`, drivers; events land exactly or by interpolation |
| [layout and arrows](decisions/2026-12-01-layout-and-arrows.md) | Two libraries (`src/`, `compute/`); one role per folder; imports run one way; nothing imports `slop/` |
| [slop rule](decisions/2026-12-01-slop.md) | Unreviewed code stays in `slop/`; pieces leave only when promoted, reviewed and rewritten |
| [data rules](decisions/2026-12-01-data.md) | `data/` committed and needed, `output/` disposable, big data outside git |
