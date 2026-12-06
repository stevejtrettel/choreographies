# Verification audit (refactor plan, steps 4.2 and 4.3)

Each library's modules against [the verification standard](../decisions/2026-12-02-verification-standard.md):
what the standard asks of the module, the tests that cover it, and the gaps. Gaps are filled one at a
time, in the order Steve chooses; each row is updated when its gap is filled.

## TypeScript (`src/`), step 4.2 — audited 2026-12-02

### Coverage by module

| Module | Kind | What the standard asks | Covered by (test file: what) | Gap |
|---|---|---|---|---|
| `integrate/dop853-coefficients.ts` | integrator we implement | order conditions | `dop853-coefficients`: rooted-tree counts; row sums; b order 8, estimators order 5 and 3, dense output order 7; the checker catches a 1e-12 error | — |
| `integrate/dop853.ts` | integrator we implement | order; interface contract; forward–backward | `dop853`: fixed-step order 8; stage nodes; landing, and the step after a landing (added 2026-12-03); dense output (order, ends exact, C¹, doesn't change the run); rewind; failures (blow-up, NaN, oversized first step); forward then backward | — |
| `integrate/rk4.ts` | integrator we implement | the same | `rk4`: order 4; stage times; landing; dense output order; rewind; overflow; forward then backward; figure-eight closes with error ∝ h⁴ | — |
| `integrate/events.ts` | events | located times against a closed form | `events`: zeros of cos t to dense-output accuracy; zero at a step end; double crossing with the slope, wide and narrow, forward and backward (added 2026-12-03) | — |
| `integrate/sample.ts`, `trace.ts` | drivers | interface contract | `sample`, `trace`: against exact solutions; never change the steps (bitwise); failure status | — |
| `model/nbody.ts` | equations of motion | rhs against an independent form; E, P, J conserved; invariances | `model-nbody`: forces = gradient of U by differences (a = 1, 2, unequal masses); rhs = a separate hand-written figure-eight rhs; third law; central configurations against known constants; invariance under rotation; E and J conserved along the figure-eight; frame changes and `scaleToEnergy` | — (momentum along a run and translation invariance added 2026-12-03) |
| `coords/shape.ts` | change of coordinates | round trip; invariances | `shape`: Hopf map identities; invariance under translation, rotation, scaling, reflection; `configuration(s, I)` back to s, and near the 1–2 collision down to the collision itself (added 2026-12-03, with `brakeState` there); special points and Û against the literature | — |
| `coords/syzygy.ts` | events | located times; counts on a known orbit | `syzygy`: area rate against a difference; line angle; figure-eight: 6 syzygies per period, T/6 apart, word (abc)(abc); Šuvakov words repeat | — |
| `ics/initial-conditions.ts` | known orbits and data | what each source states | `initial-conditions`: every file parses, sources and links; orbit types; each entry kind; E, J, momentum per paper; listed orbits close after one period, each with a stated bound | — |
| `ics/free-fall.ts` | data | — | `initial-conditions`: at rest, centre at the origin, E = −1, same shape; the λ^{3/2} time scaling is used by `brake-orbit` (Li–Liao orbits refine only by their printed rounding) | — |
| `coords/anosova.ts` (until 2026-12-03 `ics/free-fall-symmetry.ts`) | symmetry, and the geometry of the domain | — | `anosova`: folding, its inverse, the 12 copies tile the plane; the syzygy word of a point is the relabeled word of its folded point (a check on the dynamics). Added 2026-12-03: membership against the ordering of the sides; the boundary; the edge distance against a polyline; the clamp; a triangle's point z against its side ratios and orientation, under similarities; the fold of any triangle; the relabelings' numbering; s against the sides, and back | — |
| `ics/brake.ts` | data | — | `shape`: brake states at rest, on the Hill boundary, energy −h, J = 0; from the Lagrange point it collapses homothetically on schedule | — (tested in `shape.test.ts`; no file of its own) |
| `regularize/levi-civita.ts` | regularization | round trip; known solutions | `levi-civita`: round trip in every quadrant; an eccentric ellipse closes after one period; head-on collision through q = 0 on schedule | — |
| `regularize/levi-civita-pair.ts` | regularization | round trip; agrees with plain; through collisions | `levi-civita-pair`: round trip, pair energy, constraint; every pair matches plain DOP853 on the figure-eight; isosceles head-on collisions go through; tidal ratio | — |
| `regularize/lemaitre.ts` | regularization | the same; rhs against an independent form | `lemaitre`: round trip; K = τ(H − h); rhs = Hamilton's equations by differences of K; figure-eight against plain; head-on collisions; against switching Levi-Civita | — |
| `regularize/physical-time.ts` | driver | interface contract | `physical-time` (added 2026-12-03): landing at limits at and around a collision, forward and backward, both steppers; the landed state against plain DOP853 and between the two regularizations. `lemaitre` (as a Stepper: landing, interpolation, rewind, moving centre of mass); its functions are also used inside `RegularizedStepper` and so run in `switching` | — |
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
| anosova (then free-fall-symmetry; five tests added since this count) | 5 | 0 | 0 | 0 | 5 (1) |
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
   - ~~`free-fall-symmetry` (now `anosova`) draws its points with `Math.random`~~ Fixed 2026-12-03: a fixed generator.
   - ~~Simó's closing test name "≤ 5e-7"~~ Fixed 2026-12-03: 5.2e-7. (Hristov 2022's "≤ 9e-8" was right:
     those values are over the whole set, as the table's comment says.)
   - ~~Two bounds at about 1 unit in the last place~~ Fixed 2026-12-03: both now 4ε relative.
3. ~~`RegularizedStepper` is never run with a moving centre of mass.~~ Filled 2026-12-03: the Pythagorean
   start moving and started at t0 = 3, against plain DOP853 and against the start at rest carried along.
   Three one-line breaks of the centre-of-mass handling (in `switching.ts` and `physical-time.ts`) are
   each caught by it and by no other test.
4. ~~Small: momentum along a run and translation invariance in `model-nbody`~~ Filled 2026-12-03.
   Left as it was: `physical-time` had no test file of its own; it was covered through the Lemaître and
   switching tests, including the moving centre of mass from a start time other than 0. (It has one
   since 2026-12-03, for the landing: see the end of this file.)

**Step 4.2 is complete (2026-12-03).**

## Julia (`compute/src/`), step 4.3 — audited 2026-12-03

### Coverage by module

| Module | Kind | What the standard asks | Covered by (test file: row) | Gap |
|---|---|---|---|---|
| `engine/numbers.jl` | derivatives | against differences at higher precision | `numbers` 3, 4: 2000 random expressions, derivatives against 256-bit differences; values identical in every bit to the plain computation; 5: no fused or reordering operations in the source | — |
| `engine/equations.jl`, `regularization.jl` | interfaces | — | used by every run | — (no code beyond `NoRegularization`, run in `run` 3) |
| `engine/run.jl` | driver | interface contract | `loop` 1–3, `run` 1, 3, 6: landing on the end time; one leg and no chart steps without regularization; legs counted; observer sees each step and can stop (in either chart); step limit reported | The statuses `:method_failed` and `:landing_failed` are never produced by a test. |
| `engine/fixedtime.jl` | derivatives | against an independent truth | `run` 4, 5, 7: three-body derivatives through charts against central differences of double-double plain runs; without the correction they are wrong by > 1e-2; derivatives an observer sees inside a chart match a run landed there | — |
| `engine/integrators/common.jl`, `vern9.jl` | integrator we use | accuracy at our tolerances, with derivatives | `run` 1–4 (double and double-double): against Kepler's equation, inside and through charts; derivatives against differences of the closed form; `loop` 1; `cross` 2 | — |
| `engine/integrators/taylor.jl` | integrator we use, with our changes | the changes (rule 3, rule 5); accuracy | `taylorchanges`: T1–T3 each with a case that fails without it; `taylorform`: fast path = general path, series identical; `run` 1–4 in both number types | — |
| `threebody/cartesian.jl` | equations of motion | rhs against an independent form; E, P, J conserved; invariances | Two bodies (third mass 0) against Kepler (`run` 1–3); three bodies against the TypeScript library (`cross`); energy kept through charts (`run` 4) | Momentum and angular momentum are not checked along a three-body run; no invariance tests. ~~`energy` and `force_function` have no independent check~~ Added 2026-12-03 (`cartesian`): both, and the accelerations, against formulas written in the test in 256 bits. (They were checked only indirectly before: the charts take the energy from `energy`, so the other tests do fail on a broken one, one of them only after 29 minutes.) |
| `threebody/levicivita.jl` | chart, regularization | round trip; rates; agreement with plain; through collisions | `levicivita` 1, 3–6: round trip and z² (300 random states, two number types); chart rates against plain rates; the clock's rate; both branches of the square root; its derivative against the closed form; the chart rule; `run` 1: in and out of a chart against Kepler | No run through an exact collision, where the plain equations fail (the TypeScript tests have head-on collisions). |
| test truths, `test/fast/reference.jl` | — | rule 1: independent of the code | Kepler's equation in 256 bits, written for the tests | The truths are not checked themselves (e.g. Kepler's equation residual, energy of the closed form). `bnd`, `radial_fall` and `radial_fall_time` are never used. |

### Bounds and their reasons (rule 2)

Each test writes its measured value and bound to `output/compute/tests/`, so the margins can be read off
the logs (2026-12-03): 63 rows. The files themselves give reasons as follows:

| Test file | Rows | Reason in the file |
|---|---|---|
| `crosslanguage` | 10 | measurements and margin in the header (step 3.6) |
| `taylorchanges` | 6 | measurements in the header |
| `taylorform` | 5 | measurement in the header (values identical: bound 0) |
| `numbers` | 2 | none (1e-12, 1e-28 relative; measured 2.1e-14, 1.6e-30) |
| `levicivita` | 9 | none: multiples of ε (4ε to 10⁵ε) with no reason; margins 4× to 31 000× |
| `loop` | 2 | none: 100 tol; margins 145× and 1140× |
| `slow/run` | 29 | none: 100 tol, 1000 tol, 1e-8, 1e-7 with no reason; margins 15× to 10²⁴× |

So 21 of 63 rows have their reason written; the other 42 have none, and most of those are very loose:
for example, `run` 7's bound 1e-7 against measurements of 5e-16 (double) and 1.5e-31 (double-double), and
`run` 2's 1000 tol against 2.0e-32 in double-double (5·10¹⁰×). One is tight: `lc 3`'s clock rate in
double-double, 4×. In `run` 4 both double-double runs measure 4.54e-12, the accuracy of the
difference truth itself (6.7e-12, row 4's first line), so that bound is set by the truth, not the run.

### Summary of gaps (Julia)

1. ~~**Rule 2: 42 of 63 rows have no stated reason**, in `numbers`, `levicivita`, `loop` and `slow/run`.~~
   Filled 2026-12-03: each of the four files states its reasons and measurements in its header or beside
   the bound. `slow/run` has per-case bounds about 10× the measurement, floored at 100 ε; its
   double-double derivative bound (5e-11) is 10× the truth's own error. `levicivita` row 1 is from
   rounding counts (16u), row 3's rates about 10× measured (256u); `loop` 1e-12 and 1e-11; `numbers`
   2e-13 and 2e-29. The table above records the state before.
2. ~~`energy` and `force_function` have no independent check.~~ Filled 2026-12-03: `test/fast/cartesian.jl`.
3. ~~No run through an exact collision.~~ Filled 2026-12-03: `test/fast/collision.jl`, the straight fall
   through a collision, landing at 13 times about it and after five collisions. It found a bug:
   `land_in_chart` (plain Newton, 20 trials) failed or threw on 10 of 52 landings within 0.01 of the
   collision, where the clock flattens to a triple root; it now keeps the root bracketed. The two truths
   it needed, Kepler at e = 1 and the cycloid, had the same flaw (separations of 0.92 and 0.59 where the
   truth is 2e-11 and 1e-5); they now bisect, checked in `test/fast/truths.jl`. The TypeScript stepper
   was run on the same fall: every landing hits its clock to 5.6e-16 (its `sAtTime` was already
   bracketed); no change. (Not so at limits within 3e-13 of a collision time, which that run did not
   try: see the end of this file.)
4. ~~Momentum and angular momentum along a three-body run; invariances.~~ Filled 2026-12-03:
   `test/fast/invariance.jl`, a three-body run with unequal masses and angular momentum through 5 legs,
   four configurations: momentum and centre of mass at rounding, J and H drift about tol, rotation,
   reflection, relabelling, scaling and time reversal; translation and boost on the plain equations.
   It found that `SwitchingLeviCivita` ran a start whose centre of mass moves and returned :ok, off by
   4.5; it now refuses such a start (`check_start`, 64 ε). The check found two test starts centred only to
   double rounding in double-double runs (the cross-language reference, `three_body_start`); both are now
   centred in their own number type. Doing so showed that the central-difference truth of `slow/run` 4 is
   good to a few 1e-12, which its bound (5e-11) allows.
5. ~~Small: the statuses `:method_failed` and `:landing_failed` are never produced; the test truths are not
   checked themselves, and three reference functions are unused.~~ Filled 2026-12-03.
   - Truths: every one is checked in `truths.jl` against something independent (Kepler's residual and
     constants of the motion, the cycloid against Kepler at e = 1 and its expansion, the starts centred
     and at the energy they claim). Checking them found the bisection of 9fabbae looping for ever at a
     root of exactly 0; fixed (335bbce). `bnd` is deleted.
   - Statuses: `failures.jl` produces both, with the plain equations into a collision and with stand-in
     methods. It found three flaws, fixed in 2d5cbc3: the Taylor package threw inside a step instead of
     the run ending with a status; `flow` threw instead of reporting; and a failed run reported the
     start of its leg, not its last accepted step.

**Step 4.3's gaps are all filled (2026-12-03).**

Later, from the reading pass (docs/plans/reading-pass.md §7), four flaws at the edges of the contract,
each fixed with a test that failed before the fix (2026-12-03):
- J1: a run stopped by its step limit inside a chart, without an observer, reported its derivative parts
  at fixed chart clock, not fixed time (off by 7.4). `failures.jl` row 4.
- J2: `check_start` checked only the values; a derivative part that moves the centre of mass came back
  off by m1/M, ok. It now checks each derivative part too. `invariance.jl` row 6.
- J3: a pair with a zero mass was put in a chart, which divides by its reduced mass (Vern9 failed at
  t = 0, Taylor threw); such a pair now has no chart (`select_chart`, so `select` now receives the plain
  equations). And an ErrorException while opening a leg, or a Taylor flow, escaped the run; it now ends
  :method_failed. `failures.jl` rows 5 and 6, `levicivita.jl` row 6.
- J4: a negative end time was run, and with charts ended ok and wrong (0.57 at t = −3); it is now refused.
  `failures.jl` row 7.

Later still (2026-12-03), the same flaw as step 4.3's gap 3, in TypeScript:
- `landAtTime` (`src/regularize/physical-time.ts`) corrected a landing by plain Newton, 4 times. At
  limits around an exact collision, 394 of 2900 landings failed: the switching stepper returned
  "reachedLimit" short of the limit (tolerances 1e-12, 1e-13), or a step ended past the limit (Lemaître
  at 1e-12 by up to 7e-8; both steppers at looser tolerances). It now keeps the root bracketed, and
  itself says whether it landed. `test/physical-time.test.ts`; details in reading-pass.md, decision 2.

And three more from the reading pass's ranked findings (2026-12-03), each with a test that failed before:
- Finding 1: `configuration(s, I)` (`src/coords/shape.ts`) took 1 + s1 from s1 near the 1–2 collision,
  where it cancels: I off by 5.2e-9 at angle 1e-4 from the collision point, 2.4e-2 at 1e-7, and the
  collision itself returned below 1.5e-8. It now takes the small part from s2 and s3. `shape`, two tests.
- Finding 3: `EventLocator` (`src/integrate/events.ts`) found no double crossing going backward: both
  the test on the slopes and the search for the extremum assumed t increases along the step. `events`,
  one test.
- Finding 5: after a step cut short by `tLimit`, DOP853 (`src/integrate/dop853.ts`) proposed the next
  step from the cut one: up to 8 extra steps per landing, and `stepTooSmall` after a limit one ulp
  ahead. It now keeps the step proposed before the cut. `dop853`, two tests.

And the consolidation the reading pass named (finding 6, 2026-12-03): the geometry of the Anosova domain is
one module, `src/coords/anosova.ts`, with five more tests in `anosova`. Each new function was compared
with the copy it replaced before replacing it (identical to the last bit, except the figures' fold: 5.6e-16),
and the figures that use it came out the same files byte for byte. Details in reading-pass.md, decision 6.
