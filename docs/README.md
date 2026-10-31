# docs

- `plans/` are exploratory notes and may change.
- `decisions/` are dated and binding: code follows them.

## Plans

| Document | What it is | Status |
|---|---|---|
| [plan.md](plans/plan.md) | Overall plan: principles, architecture, modules, milestones | **current** |
| [papers.md](plans/papers.md) | The target papers (brake orbits and syzygies; Jacobi–Maupertuis diameter) and what they need from the code | current |
| [literature.md](plans/literature.md) | Literature sweep: formulas, algorithms, reference values for tests | reference |
| [shape-sphere.md](plans/shape-sphere.md) | Shape sphere coordinates and brake initial conditions | implemented (`src/coords/shape.ts`, `src/ics/brake.ts`) |
| [dop853.md](plans/dop853.md) | DOP853 specification, following Hairer | implemented (`src/integrate/dop853.ts`) |
| [integrator-build.md](plans/integrator-build.md) | Step-by-step build plan for the integrator | done; kept as a record |
| [symmetry.md](plans/symmetry.md) | Symmetry groups on loop space; the figure-eight's D6 | draft (the data format is provisional) |
| [newton-poincare.md](plans/newton-poincare.md) | Explainer: refining periodic orbits by Newton on a Poincaré (syzygy) return map; symmetries, reduction, sources | draft, no code yet |
| [data-sources.md](plans/data-sources.md) | Published three-body periodic orbits and choreographies: where the initial conditions are, their formats, and our closure checks | reference |
| [regularization.md](plans/regularization.md) | Collision regularization (Moeckel–Montgomery, from the Mathematica notebook) and escape-map measurements | deferred |

## Decisions

| Decision | Summary |
|---|---|
| [raw indexing](decisions/2026-10-30-raw-indexing.md) | Flat `Float64Array`s with index arithmetic; positions `[x0, y0, x1, y1, …]` |
| [conventions and objects](decisions/2026-10-30-conventions-and-objects.md) | Montgomery's signs (`U > 0`, `L = K + U`, `H = K − U`); descriptive names; mathematical things are objects |
| [integrator interface](decisions/2026-10-30-integrator-interface.md) | `OdeSystem`, `Stepper`, drivers; events land exactly or by interpolation |
