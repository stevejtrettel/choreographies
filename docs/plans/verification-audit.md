# Verification audit (refactor plan, steps 4.2 and 4.3)

Each library's modules against [the verification standard](../decisions/2026-12-02-verification-standard.md):
what the standard asks of the module, the tests that cover it, and the gaps. Gaps are filled one at a
time, in the order Steve chooses; each row is updated when its gap is filled.

## TypeScript (`src/`), step 4.2 — audited 2026-12-02

### Coverage by module

| Module | Kind | What the standard asks | Covered by (test file: what) | Gap |
|---|---|---|---|---|
| `integrate/dop853-coefficients.ts` | integrator we implement | order conditions | `dop853-coefficients`: rooted-tree counts; row sums; b order 8, estimators order 5 and 3, dense output order 7; the checker catches a 1e-12 error | — |
| `integrate/dop853.ts` | integrator we implement | order; interface contract; forward–backward | `dop853`: fixed-step order 8; stage nodes; landing; dense output (order, ends exact, C¹, doesn't change the run); rewind; failures (blow-up, NaN, oversized first step); forward then backward | — |
| `integrate/rk4.ts` | integrator we implement | the same | `rk4`: order 4; stage times; landing; dense output order; rewind; overflow; forward then backward; figure-eight closes with error ∝ h⁴ | — |
| `integrate/events.ts` | events | located times against a closed form | `events`: zeros of cos t to dense-output accuracy; zero at a step end; double crossing with the slope | — |
| `integrate/sample.ts`, `trace.ts` | drivers | interface contract | `sample`, `trace`: against exact solutions; never change the steps (bitwise); failure status | — |
| `model/nbody.ts` | equations of motion | rhs against an independent form; E, P, J conserved; invariances | `model-nbody`: forces = gradient of U by differences (a = 1, 2, unequal masses); rhs = a separate hand-written figure-eight rhs; third law; central configurations against known constants; invariance under rotation; E and J conserved along the figure-eight; frame changes and `scaleToEnergy` | Momentum is not checked along a run (the third-law test shows why it is conserved; the figure-eight's is zero). Translation invariance is not tested. |
| `coords/shape.ts` | change of coordinates | round trip; invariances | `shape`: Hopf map identities; invariance under translation, rotation, scaling, reflection; `configuration(s, I)` back to s; special points and Û against the literature | — |
| `coords/syzygy.ts` | events | located times; counts on a known orbit | `syzygy`: area rate against a difference; line angle; figure-eight: 6 syzygies per period, T/6 apart, word (abc)(abc); Šuvakov words repeat | — |
| `ics/initial-conditions.ts` | known orbits and data | what each source states | `initial-conditions`: every file parses, sources and links; orbit types; each entry kind; E, J, momentum per paper; listed orbits close after one period, each with a stated bound | — |
| `ics/free-fall.ts` | data | — | `initial-conditions`: at rest, centre at the origin, E = −1, same shape; the λ^{3/2} time scaling is used by `brake-orbit` (Li–Liao orbits refine only by their printed rounding) | — |
| `ics/free-fall-symmetry.ts` | symmetry | — | `free-fall-symmetry`: folding, its inverse, the 12 copies tile the plane; the syzygy word of a point is the relabeled word of its folded point (a check on the dynamics) | — |
| `ics/brake.ts` | data | — | `shape`: brake states at rest, on the Hill boundary, energy −h, J = 0; from the Lagrange point it collapses homothetically on schedule | — (tested in `shape.test.ts`; no file of its own) |
| `regularize/levi-civita.ts` | regularization | round trip; known solutions | `levi-civita`: round trip in every quadrant; an eccentric ellipse closes after one period; head-on collision through q = 0 on schedule | — |
| `regularize/levi-civita-pair.ts` | regularization | round trip; agrees with plain; through collisions | `levi-civita-pair`: round trip, pair energy, constraint; every pair matches plain DOP853 on the figure-eight; isosceles head-on collisions go through; tidal ratio | — |
| `regularize/lemaitre.ts` | regularization | the same; rhs against an independent form | `lemaitre`: round trip; K = τ(H − h); rhs = Hamilton's equations by differences of K; figure-eight against plain; head-on collisions; against switching Levi-Civita | — |
| `regularize/physical-time.ts` | driver | interface contract | `lemaitre` (as a Stepper: landing, interpolation, rewind, moving centre of mass); its functions are also used inside `RegularizedStepper` and so run in `switching` | No test of its own. `CenterOfMassMotion` is checked with Lemaître only. |
| `regularize/switching.ts` | regularization | agrees with plain; through collisions; interface | `switching`: ρ and chart choice with hysteresis; Pythagorean problem against plain DOP853; head-on collisions; forward through a collision and back; interpolation and rewind | — (moving centre of mass added 2026-12-03) |
| `refine/brake-orbit.ts` | Newton | converges; finds known orbits | `brake-orbit`: least squares; Li–Liao orbits move only by their printed rounding; converges from 0.002 off to the same orbit; residual same with and without charts; rest returns | — |
| `sections/figure-eight.ts` | section | events; counts and fixed points on a known orbit | `sections` (added 2026-12-02): the start has energy h and J = 0; Simó's E and H3 are fixed points of the map (6 passages) over 10 iterates | — |
| `sections/brake-342.ts` | section | the same | `sections` (added 2026-12-02): the section point at a rest is the start; its velocity part is the rate of its position part (central differences); the periodic brake orbit and Ivan's H1, H2 return after 1, 14, 16 crossings over 3 periods; switching and Lemaître give the same points | — |


### Bounds and their reasons (rule 2)

Every numeric bound in an assertion of the 17 numerical test files (not `layers`, `cross-language`),
classified by the reason the file gives for it: theory, a measurement next to it, the precision of a
source, or none. Exact comparisons, sign checks and counts are not bounds. "Rounding-size": a bound of
1e-15 or 1e-14 on an identity or round trip, with no reason written. (Counted 2026-12-02 by reading
each file; a sample of the "none" cases checked by hand.)

| Test file | Bounds | Theory | Measured | Source | None (of which rounding-size) |
|---|---|---|---|---|---|
| brake-orbit | 12 | 0 | 0 | 2 | 10 (2) |
| dop853-coefficients | 5 | 0 | 4 | 0 | 1 |
| dop853 | 19 | 2 | 9 | 0 | 8 (1) |
| events | 6 | 1 | 2 | 0 | 3 |
| free-fall-symmetry | 5 | 0 | 0 | 0 | 5 (1) |
| initial-conditions | 26 | 1 | 11 | 0 | 14 (7) |
| lemaitre | 21 | 0 | 2 | 0 | 19 (2) |
| levi-civita-pair | 12 | 0 | 0 | 0 | 12 (3) |
| levi-civita | 13 | 0 | 0 | 0 | 13 (3) |
| model-nbody | 32 | 0 | 1 | 2 | 29 (17) |
| ode-problems | 8 | 0 | 0 | 0 | 8 (4) |
| rk4 | 10 | 4 | 2 | 0 | 4 |
| sample | 3 | 1 | 0 | 0 | 2 |
| shape | 29 | 0 | 0 | 1 | 28 (14) |
| switching | 11 | 0 | 0 | 0 | 11 |
| syzygy | 7 | 0 | 0 | 0 | 7 (1) |
| trace | 3 | 0 | 0 | 0 | 3 |
| **total** | **222** | **9** | **31** | **5** | **177 (55)** |

The reasons that are written are mostly in four places: the calibration comments of `dop853` and
`rk4`, the table of closing bounds in `initial-conditions` (each with its measurement), and the
order-condition tolerance of `dop853-coefficients`. The regularization, model and shape tests give
almost none. One written reason does not add up: `initial-conditions` line 83 says E carries "~1e-13
relative rounding" of K and U ≈ 1370, which would be ~1e-10 absolute, above the bound of 1e-11 that
the test applies (and passes).

### Summary of gaps (TypeScript)

1. ~~`sections/` has no tests (both files).~~ Filled 2026-12-02: `test/sections.test.ts`, six tests; each
   was shown to fail when the code it checks is broken (one changed line each).
2. ~~**Rule 2: 177 of 222 bounds have no stated reason.**~~ Filled 2026-12-02/03: every bound in the 17
   files now has its reason (rounding, theory, source precision, or its measurement beside it), one
   commit per file. Bounds far from about 10× their measurement were moved to it; most were looser
   (up to 13000×), a few tighter (Alex's orbit closing at 1.6×, RK4's backward retrace at 2.3×). Found
   on the way, not yet acted on:
   - ~~**A bug in `integrate/trace.ts`:**~~ Fixed 2026-12-03, with a test that failed before the fix
     (gaps now ≤ 0.232 for the step sizes that gave 0.30). `traceTo` can leave more than `dtMax` between samples. After a
     step shorter than `dtMax` emits nothing, the next step's pieces are counted from the last sample
     but placed from the step's start. Measured: gap 0.30 with `dtMax` 0.25 (exponential decay,
     DOP853 with `hmax` 0.2). The test misses it because DOP853's steps there are longer than `dtMax`.
   - `free-fall-symmetry` draws its points with `Math.random`, so it is not reproducible (the other
     tests use a fixed generator, as `model-nbody` says they should). 150 runs all passed.
   - Two test names state a measured value that is out of date: Simó's closing "≤ 5e-7" (measured
     5.2e-7), and Hristov 2022's "≤ 9e-8" (the whole set; the subset tested measures 7.4e-9).
   - Bounds within about 1 unit in the last place: "λ = U at rest" (`model-nbody`) and "exact
     solutions start at y0" (`ode-problems`, measured exactly 1 ulp). They pass, with no room.
3. ~~`RegularizedStepper` is never run with a moving centre of mass.~~ Filled 2026-12-03: the Pythagorean
   start moving and started at t0 = 3, against plain DOP853 and against the start at rest carried along.
   Three one-line breaks of the centre-of-mass handling (in `switching.ts` and `physical-time.ts`) are
   each caught by it and by no other test.
4. Small: momentum along a run and translation invariance in `model-nbody`; `physical-time` has no
   test file of its own (covered through Lemaître and switching).

## Julia (`compute/src/`), step 4.3

Not yet audited.
