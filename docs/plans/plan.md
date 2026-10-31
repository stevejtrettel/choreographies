# Choreographies — Plan (draft)

A toolkit for finding, refining, analyzing, and visualizing solutions of the
planar N-body problem: choreographies and other periodic orbits, brake
orbits and syzygies, and Jacobi–Maupertuis geometry. Built with Richard
Montgomery.

Status: **draft, under discussion.** Nothing here is final.

---

## Principles

1. **Compute and visualization are separate.** The numerical core produces
   well-defined *data products* (below). The visualizer consumes only those.
   Core never imports rendering code; the visualizer never does numerics
   beyond interpolation/projection for display.
2. **Core is pure TypeScript with no DOM dependencies.** The same code runs live in the
   browser (in Web Workers), in batch from Node, and in tests.
3. **Live first.** Prefer algorithms and data layouts that are fast enough to
   run interactively. Heavy or high-precision work can move to background
   jobs, possibly in other languages, communicating via the orbit file format.
4. **Hot loops use flat typed arrays.** `Float64Array` state, RHS functions write into
   preallocated buffers, no allocation per step.
5. **Every component is tested against known solutions.** Lagrange, Euler, and figure-eight
   are permanent regression tests; integrators get convergence-order tests;
   hand-written derivatives get finite-difference checks.
6. **Planar to start.** Keep the dimension generic where it costs
   nothing (potential, integrators); allow planar-specific code (complex
   Fourier coefficients, SO(2) symmetry) where it simplifies things.

---

## Decisions so far

- **Doubles everywhere.** No extended precision for now. Integrators use
  compensated summation and ship with accuracy checks (forward/backward
  return, tolerance comparison). Double-double only if a concrete problem
  needs it.
- **One physical system, two views.** The physical system (masses, potential,
  derivatives) is shared. The *path view* (loops, action) and the *state
  view* (phase space, flow, IC spaces) are both first-class, each with an
  abstract interface and finite approximations underneath (Fourier etc. for
  loops; integrators for the flow). *Bridges* connect them: loop → initial
  state → integrate → check closure; trajectory → FFT → loop.
- **State = positions + velocities.** Convert to momenta when an algorithm
  needs them.
- **Symmetry is data, applied to a general loop space ("option B").** Loops
  store all N bodies. A symmetry group is given by generators, each acting on
  time, the plane, and body labels. The fixed (symmetric) subspace is
  computed automatically, and optimizers work in its reduced coordinates.
  First implementation: the choreography group only; reflections etc. next.
  Convention, composition rule, and the figure-eight (D6) worked example:
  [symmetry.md](symmetry.md).

---

## Architecture

One package. Dependencies run one way: `examples/ → viz/ → src/`.

```
src/        the mathematics: no DOM, no Node APIs (checked by src/tsconfig.json)
viz/        drawing components (three.js / SVG) and the live runner
examples/   pages; `npm run dev` opens the main page, one card per folder
data/       inputs as JSON; data/ics/ holds initial conditions from papers
test/       tests of src/ (node --test)
docs/       plans/ and decisions/ (index: docs/README.md)
slop/       experiments and one-off scripts (`npm run slop` serves its pages)
output/     everything generated (gitignored)
```

The initial-condition files in `data/ics/` (format: `data/ics/README.md`)
are the first version of the "orbit file format": the contract between
the mathematics, the pages, and any future non-TS tools.

---

## Core modules

| Module | Responsibility |
|---|---|
| `model` | Masses, force function `U` (`1/r^a`, Newtonian `a=1`, strong force `a=2`), forces, energy, angular momentum, moment of inertia, center of mass |
| `coords` | Jacobi coordinates, size `r = √I`, shape sphere (affine chart and S²), maps both ways |
| `ics` | Initial-condition spaces: low-dimensional parametrizations mapped into full phase space, for scanning and shooting. First example: brake orbits from the shape sphere at fixed energy |
| `paths` | Representations of paths: periodic loops (Fourier first) and paths with boundary conditions (fixed endpoints, endpoint free on a constraint set); evaluation at any `t`; derivatives |
| `symmetry` | Symmetry groups acting on loop space (choreography constraint, time reversal, reflections, rotations); projection onto fixed subspaces |
| `action` | Functionals on paths, with gradient and Hessian: Hamilton's action (fixed period) and Jacobi–Maupertuis length (fixed energy) |
| `optimize` | Minimizers (gradient/BFGS/Newton/trust region); later saddle-point methods |
| `integrate` | Integrators for **any** ODE system (Cartesian N-body, reduced/blown-up shape equations, variational equations); adaptive explicit RK, Gauss–Legendre IRK, Taylor, symplectic composition; dense output; **events** with accurate root location |
| `refine` | Newton/shooting for conditions at a time or event: periodicity, orthogonality at the kth syzygy, etc., with phase conditions for continuous symmetries |
| `continuation` | Pseudo-arclength continuation in parameters (rotating-frame ω, masses, exponent `a`) |
| `analysis` | Syzygy types and sequences, monodromy & Floquet multipliers, Morse index, central configurations, flow-induced maps (e.g. the syzygy map) |
| `linalg` | Small dense linear algebra: LU, symmetric eigen, nonsymmetric eigen |

---

## Data products (core → viz boundary)

The visualizer should be able to work entirely from these. A first pass:

- **`Orbit`**: a periodic solution. Masses, period, loop representation
  (e.g. Fourier coefficients) that can be evaluated at any `t`, plus metadata
  (symmetry group, action, energy, angular momentum, provenance).
- **`Trajectory`**: output of an integration. Times plus states, optionally
  with dense output for smooth evaluation between steps.
- **`Diagnostics`**: time series from computations: energy error, step
  sizes, action vs. iteration, gradient norm vs. iteration, Newton residuals.
- **`Family`**: a sequence of orbits along a continuation branch, with the
  parameter values and stability along it.
- **`ShapeCurve`**: an orbit or trajectory projected to the shape sphere,
  with collision points and syzygy crossings marked.
- **`Spectrum`**: Floquet multipliers, Hessian eigenvalues, Morse index.

Open question: should products be plain serializable data (JSON-friendly,
easily passed to workers and written to disk), with evaluation helpers
alongside, rather than class instances? (Leaning yes.)

---

## Milestones

**M0 — Scaffold.** *Done (2026-10-30):* one package, strict TS,
`node --test`, core checked without DOM/Node types. A three.js page comes
with the first demo.

Reordered 2026-10-30: the brake → syzygy pipeline comes before action
minimization (see [papers.md](papers.md)).

**M1 — Model + coordinates + first integrator.** *Mostly done:* model
(`src/model/nbody.ts`), shape-sphere coordinates (`src/coords/shape.ts`),
DOP853 with dense output, sampling and tracing drivers, all tested. Still open:
`rewind()`, events, the Pythagorean stress test. Planar `model`; `coords`
(Jacobi, size/shape, shape sphere); one adaptive integrator for generic
ODE systems; `Trajectory` + `Diagnostics` products. Tests: Lagrange and
Euler solutions, conservation of energy and angular momentum, convergence
order, coordinate round trips; the Pythagorean problem as a stress test. Minimal viz:
a trajectory and an energy-error plot. First integrator: DOP853, specified in
[dop853.md](dop853.md), with generated and verified coefficients. The step-by-step
build plan is in [integrator-build.md](integrator-build.md).

**M2 — Events + brake orbits → syzygy map.** *Started:* brake initial
conditions from the shape sphere (`src/ics/brake.ts`). Events and the syzygy
map are not yet built. Dense output and event
location; syzygy detection and type; the brake initial-condition space
(shape sphere at fixed energy). Demo: pick a shape, watch the brake orbit
fall to syzygy; sample the syzygy map over the shape sphere. Check against
Moeckel–Montgomery–Venturelli Fig. 5 and Conjecture 1 (`İ < 0`).

**M3 — Paths + action → figure-eight.** Fourier loops, choreography
`symmetry`, Hamilton's action with gradient, a first minimizer. Goal: start
from a rough guess and converge to the figure-eight. Tests: finite-difference
gradient check; figure-eight action matches the literature value. JM length
on open paths can come next, using the same machinery.

**M4 — Refinement.** Integrate the minimizer forward and confirm that it
returns to its start. `refine` via shooting/Newton, for periodicity and for
conditions at events (e.g. orthogonal syzygy → periodic brake orbit).
Variational equations, monodromy, Floquet multipliers. The figure-eight
becomes a high-accuracy regression orbit.

**M5 — Orbit schema + catalog + explorer.** *Started early:* `data/ics/`
(initial conditions from papers) and the examples main page. Freeze v1 of the file
format; batch scripts; an app that loads orbits and shows physical space,
the shape sphere, and diagnostics live.

**M6 — Continuation.** Rotating-frame families, mass and exponent
continuation, with stability tracked along the branch.

**Deferred:** collision regularization and a free-fall escape map; what
we measured and learned, including the Moeckel–Montgomery formulation from
Steve's Mathematica notebook, is in [regularization.md](regularization.md).

**Later / as needed:** more integrators (Taylor, Gauss–Legendre, symplectic
composition); regularization near collisions; saddle-point methods and Morse
index; double-double arithmetic for refinement; non-TS background tools
(high precision, rigorous validation) that speak the orbit schema.

---

## Who does what

- **Steve:** directs. Sets goals, makes design decisions, reviews.
- **Claude:** plans and writes all the code (numerics included), tests,
  docs, and literature checks. Builds in small explained pieces and checks
  in on decisions.
- **Richard:** (to discuss)

---

## Open questions

1. **Research targets:** first two papers are recorded, with what each needs
   from the code, in [papers.md](papers.md): *From Brake to Syzygy* (brake
   orbits, the syzygy map) and *Negative-energy N-body has finite diameter*
   (JM distance to the Hill boundary). Milestones were reordered to match.
   Formulas, algorithms, reference values, and candidate experiments from a
   wider literature sweep: [literature.md](literature.md).
2. **Phase-state layout:** positions are body-major `[x0,y0,x1,y1,…]`
   with raw indexing (see
   [decision](../decisions/2026-10-30-raw-indexing.md)). Still open: how
   positions and velocities combine into one state, e.g. `[q | v]`.
   Decide together with the integrator interface.
3. **Path representation:** Fourier for loops; what for open paths with
   boundary conditions (sine series, splines, time-discretized)?
4. **Data products:** plain data or classes? How does dense output
   serialize?
5. **Units/normalization:** `G = 1`; how do we fix the period vs. energy
   scaling?
