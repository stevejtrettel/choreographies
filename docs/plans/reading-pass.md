# Reading pass (refactor step 5), 2026-12-03

This is the first reading of the libraries module by module, against the verification standard
(docs/decisions/2026-12-02-verification-standard.md). It is written to be audited: every claim is marked
with how it is known.

- **[rerun]**: demonstrated by a script, and the demonstration was rerun independently before writing it here.
- **[ran]**: demonstrated by a script (a mutation, a sweep, a fuzz), not rerun.
- **[read]**: from reading the code, or checking a formula by hand. Not executed.

The demonstration scripts are in the session scratchpad, not in the repository. Each finding says enough
to rebuild its demonstration in a few lines. Nothing in `src/` or `compute/` was changed during this pass.

Section 1 summarises the findings and lists the decisions they need. Sections 2–7 go module by module:
what each module computes, its conventions, whether its tests convince, and open questions. Section 8 is
consolidation.

---

## 1. Summary

The mathematics holds up. Every formula checked by hand, or against an independent computation, is
correct:
- the Newtonian model and energy scaling;
- the Hopf map and shape sphere;
- the Levi-Civita and Lemaître regularizations and the switching criterion;
- the DOP853 tableau;
- the event location;
- the brake-orbit Newton system;
- the two sections' setups.

No finding below changes a published or plotted result. The problems are of three kinds:
1. latent bugs on paths nothing uses yet (backward runs, loose tolerances, inputs no caller passes);
2. one accuracy loss near a collision;
3. tests that pass but cannot fail for some of the code they appear to cover.

### Findings, ranked

| # | Finding | Where | How known | Used today? |
|---|---|---|---|---|
| 1 | `configuration(s, I)` returns the wrong I near the 1–2 collision: I − 1 = 1.1e-4 at 1+s1 = 1e-12, 2.3e-2 at 5e-15. So `brakeState`'s I is wrong there; its energy is right. | src/coords/shape.ts:76–96 | [rerun] | yes, via `brakeState` in slop/escape-*. **Fixed 2026-12-03: see decision 1.** |
| 2 | `landAtTime` can return "ok" with t past tLimit. Its 4 Newton corrections are not enough when Lemaître's step in s is long. The miss of 1.4e-11 exceeds `landedAt`'s 1e-12, so the step counts as short, and its t is after tLimit. | src/regularize/physical-time.ts:65–82 | [rerun] at tol 1e-4; [ran] 0 of about 54 000 landings at tol 1e-12, 1e-13 | latent at the project's tolerances. **Fixed 2026-12-03, and found to be worse than this: see decision 2.** |
| 3 | `EventLocator` misses double crossings when integrating backward: the golden-section loop assumes a < b. | src/integrate/events.ts:131 | [rerun] | latent: every user integrates forward. **Fixed 2026-12-03: see decision 3.** |
| 4 | The DOP853 step-size controller is barely tested. ~~9 of 12 one-line mutations to it pass all 156 tests; the other 3 are caught only by measured closing bounds downstream.~~ **Corrected 2026-12-03, rerun on today's 170 tests (§2 lists them):** of the 9 mutations listed, 4 pass every test. The other 5 fail one test only, `cross-language fixture is up to date`, which compares a run bit for bit with a stored one; one of the 5 also trips a measured bound in `physical-time`. So no test would tell a wrong controller from a changed one: these checks detect change, not error. The finding stands. | src/integrate/dop853.ts | [rerun] the 9 listed; the other 3 of the 12 were not written down | — |
| 5 | After `step(tLimit)` with tLimit close ahead, DOP853's next h is at most 6× the clipped step. One ulp ahead, the next step returns `stepTooSmall`. | src/integrate/dop853.ts:240–245 | [rerun] | affects every exact landing, mildly (extra steps). **Fixed 2026-12-03: see decision 5.** |
| 6 | The Anosova-domain geometry is in about 7 places across src, viz, figures, examples and test. All copies agree numerically. src has no membership predicate or boundary, which is why the copies exist. | §8 | [ran] | **Done 2026-12-03: see decision 6.** |
| 7 | Code that works but is never tested: the collinear Newton mode of `refineBrakeOrbit`, unequal-mass exact collisions, backward `PhysicalTimeStepper`, landing next to a collision, `sectionCoords` at a rotated line, `scaleToEnergy` mapping solutions to solutions. | various | [ran] each works | yes |
| 8 | Input validation gaps in DOP853: `atol = 0` breaks it at a zero component; `hmax ≤ 0` or NaN is accepted (`hmax = -1` silently runs backward); `step(NaN)` acts as no limit. | src/integrate/dop853.ts | [rerun] | no caller does these |

The Julia core's findings are ranked in section 7. Its top one belongs alongside finding 1 in importance:
a run stopped at `maxsteps` inside a chart returns derivatives that are wrong by O(1). Its decisions are
numbered 9–11 there.

### Decisions for Steve

1. ~~**Finding 1:** fix `configuration` near B12 now, with a test near the collision? The fix is to compute
   |Z2| = √(½ I (1 − s1)) directly, not as |w| s2 / Z1. [read]~~ Done 2026-12-03.
   - On the side s1 < 0, |Z2| is now √(½ I (1 − s1)), and |Z1| is taken from s2 and s3: 1 + s1 =
     (s2² + s3²)/(1 − s1), which does not cancel. The second part was not in the finding: with |Z2|
     alone I is right but r12 is not (it was off by half as much as I, and 0 for 1 + s1 below 1e-15).
     The side s1 ≥ 0 is unchanged, bit for bit, and so is the cross-language fixture.
   - `test/shape.test.ts`, two tests that fail on the old code: shapes at angles 1e-1 to 1e-13 from B12
     (I, the shape back through `hopf`, r12 against its closed form, the centre of mass, three sets of
     masses) and the collision itself; and `brakeState` there (the I returned is the state's).
   - What is left is the representation: positions are rounded at size √I, so r12 read back from them
     (as `shapePotential` and `forceFunction` do) is good to 1e-16 √I and no better. At angle e from B12
     that is a relative error of about 1e-16/e in the largest term of Û. Not changed.
2. ~~**Finding 2:** make `landAtTime` keep the bracket from `sAtTime` and iterate until it converges, with
   one landing threshold instead of two (4ε and 1e-12)? Otherwise, if it cannot land, report a genuine
   short step before tLimit.~~ Done 2026-12-03.
   - The finding was not latent. A later check landed at limits around an exact collision (where the
     rate t′ is 0): at tolerances 1e-12 and 1e-13 the switching stepper returned "reachedLimit" about
     1e-4 short of the limit, on every later call too (a Newton correction went to before the start of
     the step), and Lemaître at 1e-12 ended steps past the limit by up to 7e-8. In all, 394 of 2900
     landings failed. The 54 000 landings above had none this close to a collision.
   - `landAtTime` now keeps the root bracketed and bisects when Newton leaves the bracket or stalls,
     as `land_in_chart` does in Julia. It returns whether it landed, so there is one landing test (4ε,
     or the bracket at rounding); `landedAt` is removed.
   - `test/physical-time.test.ts`: the 2900 landings (both steppers, forward and backward, five
     tolerances), and the landed state against plain DOP853 and between the two regularizations. Its
     first two tests fail on the old code. The cross-language fixture is unchanged, bit for bit.
   - Cost: away from a collision, 2 retaken steps per landing at tolerances 1e-12 and 1e-13, as before;
     within 5e-14 of a collision time, up to 23.
   - The two users in `slop/` (`langbench/exact/switching.ts`, `prototypes/floquet/variational.ts`) were
     changed only to read the new result.
3. ~~**Finding 3:** fix the direction in `extremum`, and add the backward test and a narrow double crossing
   (the present test passes with 0 search iterations)?~~ Done 2026-12-03.
   - There were two places, not one. The test on the slopes (events.ts:91) also assumed t increases
     along the step, so going backward the search was never reached. With that fixed alone, a wide
     double crossing is found (the search's first two points are already across) and narrow ones are
     not; with both fixed, all are.
   - `test/events.test.ts`: the step [6.0, 6.6] around 2π taken from either end, levels 0.99, 0.9999
     and 0.999999. It fails on the old code at the first backward case.
   - Now written down, not changed: crossings come in the order the integration passes them, and
     `direction` is the sign change as the integration sees it. Going backward, that is the opposite
     of the change with increasing t; a caller that reads −1 as "a maximum" (`brake-342`,
     `brake-orbit`) would have to flip it. No caller integrates backward today.
4. **Finding 4:** write the independent truth that docs/plans/dop853.md §7 proposed: with compensation off,
   step and evaluation counts should match Hairer's Fortran exactly. This needs the Fortran built locally.
   Alternatively, accept "tested by downstream measured bounds" and say so in the audit.
5. ~~**Finding 5:** after a step clipped by tLimit, keep the h proposed before the clip (as RK4 does)?~~
   Done 2026-12-03.
   - After an accepted step that tLimit cut short, the next h is the larger of the controller's
     proposal from the cut step and the step it had proposed before the cut. A cut step that was
     rejected and retried shorter is not a cut step any more, and nothing changes for it.
   - Measured on 20 pairs of limits δ apart (oscillator and Kepler e = 0.9, tolerances 1e-6 to 1e-13):
     each limit used to add 1.5 steps (δ = 1e-3) to 8 (δ = 1e-12); it now adds 0.55 to 0.78, for any δ.
     The error at the end is the same or smaller. A limit one ulp ahead no longer leaves a step of
     5e-15 that fails as `stepTooSmall`.
   - `test/dop853.test.ts`, two tests that fail on the old code. The cross-language fixture is
     unchanged, bit for bit (its runs are cut once, at their end).
   - This is a difference from Hairer's code (docs/plans/dop853.md §6), which returns after its cut
     step. For finding 4: a run to one end time still takes Hairer's steps.
   - ~~The measured values written beside tests that land more than once (`sample`, `trace`, the
     regularized steppers) are from before this change and were not measured again; every bound holds.~~
     Measured again 2026-12-03: every bound in the test files (830 values at 192 assertions) printed
     with the DOP853 from before this change and with today's. Apart from this change's own two tests,
     only one test's values moved: `lemaitre`, "as a Stepper in physical time", which lands at
     t = 1, 2.5 and 4 in one run (1.5e-11 → 1.3e-11 at t = 2.5, 1.1e-10 → 9.2e-11 at t = 4; landed
     against dense output 4.4e-15 → 5.4e-15). Its comments are updated. `sample`, `trace`, `switching`
     and `physical-time` did not move in any digit.
6. ~~**Finding 6:** build `src/coords/anosova.ts` (§8) and move the copies onto it? This is the consolidation
   that step 5 names.~~ Done 2026-12-03.
   - `src/ics/free-fall-symmetry.ts` moved to `src/coords/anosova.ts` (its test with it) and now also
     holds: `inDomain`, `DOMAIN_HEIGHT`, `domainBoundary`, `edgeDistance`, `clampInside`,
     `planeOfTriangle`, `foldTriangle` (the fold of any triangle; `foldFreeFall` is its special case),
     `PERMUTATIONS` and `permIndex`, `shapeOfPlane` and `planeOfShape`.
   - Compared with the copies before they were replaced. To the last bit: `foldFreeFall` at 5 548 225
     points (random, and ties: a lattice with the axes, the two unit circles, the line x = 0);
     `unfoldFreeFall` at 2 400 000; the sphere's two maps at 1 000 000 each; membership, the clamp and
     the edge distance at 2 000 000; the boundary polylines. The figures' own fold agrees with
     `foldTriangle` to 5.6e-16 in the folded point, and in the relabeling except on exact ties (413 of
     4.5 million points of a disc sampled 2401 across, where samples fall on the symmetry lines; none
     of 18 million sampled 4800 across).
   - Replaced: the two examples (`free-fall`, `integrator-comparison`), `viz/decay-map-view.ts`,
     `viz/census-coloring.ts`, `viz/census-plane.ts`, `viz/census-sphere.ts`, `figures/lib/census.ts`,
     `figures/lib/word-map.ts`, `figures/lib/shape-disc.ts`, and the outline of the domain in
     `figures/shape-space.ts` and `figures/cylinder-map.ts` (now `domainPath` in `figures/lib/svg.ts`).
   - After: the eight figures that use any of it are the same files byte for byte
     (`shape-space`, `cylinder-map` ×2, `cylinder-disc` ×2, `cylinder-discs` ×2, `cylinder-counts`); the
     five pages load and draw (`free-fall`, `integrator-comparison`, `decay-island`, `syzygy-plane` with
     its outlines, `syzygy-sphere`). The per-pixel fold takes 57 ns, as before (59 ns).
   - `test/anosova.test.ts`: five tests added, against truths that do not use the module (the ordering
     of the sides, side ratios and orientation, the distance to a polyline of the boundary, s from the
     sides). 14 one-line errors put into the new functions are each caught.
   - Left as they are: `brake-342`'s `shape` (it computes z and ż together); the figures' `RENAMINGS`
     (the same six relabelings, in the paper's body names); the unscaled start (−½, 0, ½, 0, x, y)
     written out in `ics/free-fall.ts`, `initial-conditions.ts` and three examples; the clipping paths
     in `cylinder-map.ts`, which are in the picture's own units.
   - `clampInside` is the census pages' clamp, moved unchanged. Measured now, and written in its
     comment: near the corner L it leaves a point about m/4 from the boundary, not m.
7. **Finding 7:** turn the demonstrations into tests? Each is a few lines.
8. **Unused options and exports (§8):** remove them, or keep them and test them?

---

## 2. src/integrate

### dop853-coefficients.ts
- **What:** Hairer's DOP853 tableau.
  - 12 stages, plus a first-same-as-last stage and 3 dense-output stages.
  - The order-5 estimator `er` and the order-3 estimator `bhh`.
  - The order-7 dense output.
  - Copied by a script from a pinned commit of a Fortran port; the script is deleted. [read]
- **Tests:** independent and convincing. [read]
  - Butcher order conditions by rooted trees, with the tree counts checked against OEIS.
  - Each order is checked to hold and the next to fail. Bound 5e-14 against 6.1e-15 measured.
  - A 1e-12 perturbation is shown to be caught.
- **Caveat:** the test rewrites the dense-output formula instead of reading it from the code. The runtime
  dense-output tests still cover it.
- **Unused:** about 150 named constants are exported, and nothing imports them. [ran]

### dop853.ts
- **What:** Hairer's step-size control: the mixed error norm with the err5 and err3 terms, the controller
  clamp, no growth after a rejection, and `hinit`. [read]
  - The `hinit` comparison is against the reader's memory of dop853.f, not the source.
  - `hinit` sums over the error components only. Hairer sums over all n. [read]
- **Additions to Hairer:**
  - Kahan-compensated y.
  - Error control on a prefix of the state.
  - Lazy dense output.
  - One `rewind`.
  - Non-finite values count as a rejection.
- **Conventions:**
  - Error components come first in the state.
  - h0 and hmax are magnitudes; hNext is signed.
  - Failures are statuses; misuse throws.
  - After a failure the state is the last accepted step, but that step can no longer be interpolated or
    rewound. RK4 still allows both; the `Stepper` contract doesn't say which is right. [rerun]
- **Tests:** the interface is well covered: order, landing (also backward), dense output, rewind, hmax,
  NaN. The controller is not covered (finding 4). ~~Mutations that pass every test [ran]:~~ Corrected
  2026-12-03 [rerun, 170 tests]. Mutations that pass every test:
  - remove the facOld update (dead anyway at β = 0);
  - remove the `stepTooSmall` test;
  - the 1.01 stretch → 1.0;
  - `rewind` forgets `rejectedLast`.

  Mutations that fail only `cross-language fixture is up to date` (a stored run compared bit for bit:
  it shows that the steps changed, not that they are wrong):
  - remove no-growth-after-rejection;
  - maxFactor 6 → 10;
  - the scale from |y| only;
  - compensation off;
  - `hinit` exponent 1/8 → 1/5 (this one also moves the collision time `physical-time.test.ts` checks
    before its tests, past its measured bound).
- **Doubts:**
  - Finding 5. [rerun]
  - Finding 8. [rerun]
  - Compensation covers y but not t (`tNew = tCur + h`, line 230). Over 10⁶ fixed steps of 0.1, y is
    held to 4.4e-11 but t drifts by 1.3e-6, so the gain is lost when y(t) is compared with a truth.
    Nothing tests that compensation helps. [ran; the line is read]
  - The blow-up test is named "fails cleanly before the singularity", but by its own calibration note the
    run stops at 1 + 1.2e-11, past it. Shifted to blow up at t = 0, it accepts a state at t = 1.25e-11
    with y = 4e24: the relative `stepTooSmall` test is inactive near t = 0. [rerun]
- **Unused:** the options `beta`, `safety`, `minFactor`, `maxFactor`, `compensated` and `maxRejections`
  are never set by any caller. [ran]

### rk4.ts
- **What:** classical RK4 with a fixed step. Dense output is a cubic Hermite through the step ends.
  Landing uses a 1e-9 relative slack and keeps h.
- **Tests:** convincing. [read]
  - Order 4 against exact solutions.
  - Forward then back.
  - The 10 × 0.1 landing.
  - The order of the Hermite interpolant.
  - Figure-eight closing ∝ h⁴.
  - Removing the landing slack is caught. [ran]
- **Untested:** backward landing; non-finite values that come only from f(y_new).
- **Used by:** only `examples/integrator-comparison` and the tests.

### events.ts
- **What:**
  - A sign change between the step ends: Illinois method on the dense output, to 4 ulp.
  - No sign change, but slopes pointing back toward zero at both ends: golden section finds the extremum,
    and if g crosses zero there, both roots are reported.
  - A zero exactly at a step end is reported once.
- **Conventions:** `direction` is in the order of integration, which is opposite to t for backward runs;
  the docstring doesn't say this. `scan` must follow every step, so landing on an event (rewind, then
  step to t*) needs `begin` again. That is undocumented. [read]
- **Tests:** truths in closed form (zeros of cos t, ±arccos 0.99). The double-crossing test cannot see the
  golden section: with 0 iterations it still passes, because the first two probe points already cross. [ran]
- **Bug:** finding 3. [rerun]

### sample.ts, trace.ts
- **sampleAt:** steps until the last step contains t, then interpolates. Tested against exact Kepler,
  forward and back. [read]
  - After a DOP853 failure, sampling inside the last step throws from `interpolate`. [ran]
- **traceTo:** samples so that consecutive samples move ≤ ds (max norm over the positions) and ≤ dtMax in
  time.
  - A fuzz of 300 random cases confirms both bounds and that times only increase. [ran]
  - It is forward only, and nothing checks that: on a backward stepper it returns "ok" with no samples;
    without `begin()` it steps but emits nothing. [ran]
  - ds is a chord test: an excursion that returns within one short step is not sampled. [read]

---

## 3. src/regularize

All the formulas were re-derived by hand and are correct [read]:
- Levi-Civita for Kepler: z″ = (h/2)z, t′ = |z|², and the constraint.
- The perturbed pair: F, R̈, and h recovered from the fixed total energy.
- Lemaître's map: z12² + z23² + z31² = 0, S = 2‖x‖⁴, and the Jacobian vanishes only at binary collisions.

The one exception is Lemaître's kinetic term T̃, which was not derived by hand. The tests cover it
independently: K = τ(H − h) is checked with H from Cartesian energies, the right-hand side against
central differences of K, and the motion against plain DOP853.

### levi-civita.ts, levi-civita-pair.ts
- **Conventions:**
  - Kepler state [z, z′, t]; pair state [z, z′, R, V, t], with time at index 8.
  - Inputs are in the centre-of-mass frame with zero momentum. `fromCartesian` assumes this and does not
    check it. [read]
- **Tests:** convincing for what they run.
  - Round trips.
  - A closed ellipse after one period.
  - Head-on fall at π/4.
  - Each pair against plain DOP853 on the figure-eight.
  - Isosceles collisions.
  - The tidal ratio against its asymptotic form.
- **Gaps:** h ≥ 0 is never run; no unequal-mass exact collision.

### lemaitre.ts
- The best-covered module.
  - Against switching Levi-Civita through a collision (1e-10) and the Pythagorean approach (2e-9).
  - As a Stepper: landing, rewind, moving centre of mass.
- A triple collision (x = 0) gives NaN, unguarded. [read]
- **Gaps:** unequal masses, backward runs, landing near a collision. All work when run [ran]:
  - backward to the start: 1.3e-13 isosceles, 3.7e-12 collinear (masses 1, 3, 0.5), 1.9e-12 Pythagorean;
  - Lemaître and switching agree to 8.5e-12 through unequal-mass collisions.

### physical-time.ts
- `sAtTime`: a bracketed, safeguarded Newton on the dense output. [read]
- `landAtTime`: finding 2. [rerun] (Rewritten 2026-12-03, see decision 2; the next two points describe
  the code before that.)
  - The rerun trace: misses of 6.8e-5, −5.5e-6, −2.5e-8, then 1.4e-11 at the cap.
  - A 5th and 6th correction reach −8e-15 and 0: it converges quadratically, it is just cut off.
- **Two landing thresholds:** `landAtTime` stops at 4ε; `landedAt` accepts 1e-12. A landing between the
  two gets t set exactly to tLimit while its state belongs to a slightly different time. [read]
- **Smaller points:**
  - `stats` counts the landing retakes as accepted steps (679 for 321 calls). [ran] Nobody reads it.
  - `reset` ignores `h0`. [read]

### switching.ts
- **Chart choice:** ρ_ij = r_ij / min(r_ik, r_jk). Enter at 0.1, leave at 0.2.
  - The chart is re-chosen only at step ends.
  - A new pair system is built at each entry, from the Cartesian energy.
  - One Cartesian stepper is reused across legs; this was traced through every case and is sound. [read]
- **Conventions:** the thresholds are not validated (enter < leave < 1 is needed for the kept pair to be
  the unique closest pair). No caller sets them. [read]
- **Tests:**
  - The Pythagorean problem against plain DOP853.
  - Collisions of all three pairs.
  - Forward and back through a collision.
  - Interpolation; rewind then landing.
  - A moving centre of mass.
  - The cross-language fixture.
  - Gaps: as for Lemaître.
- **A bound to remember:** at an exact collision time the two regularizations agree only to about 4e-10
  in position at tolerance 1e-13. That is expected: r ∝ |t − tc|^(2/3), so a 1e-14 error in time becomes
  about 5e-10 in position. A test that lands at a collision needs a time-error bound, as in
  compute/test/fast/collision.jl. [ran]
- **Consolidation:** `PhysicalTimeStepper` and `RegularizedStepper` duplicate their bookkeeping and the
  regularized-leg landing branch (physical-time.ts:187–225 against switching.ts:156–218). A shared helper
  would also fix finding 2 in one place. The cancellation-free complex square root is written twice
  (lemaitre.ts, levi-civita.ts). [read]

---

## 4. src/model, src/coords

### model/nbody.ts
- **What:**
  - U = Σ m_i m_j r^{−a}, with G = 1 and any a > 0. H = K − U.
  - Forces are checked as the gradient of U.
  - `scaleToEnergy`: q → λq, v → λ^{−a/2}v, with λ = (H/E)^{1/a}. [read]
  - It maps solutions to solutions with t → λ^{1+a/2}t: error 1e-13 for a = 1, 1.8e-14 for a = 2. [ran]
  - J and I are about the origin.
- **Conventions:** positions body-major, state [q | v]. Nothing assumes the centre of mass at 0.
- **Tests:** convincing.
  - Central configurations against their known constants.
  - Invariances; P, E and J along runs.
  - The energy against the literature value.
  - Small gaps: one title says a = 1, 2 but also runs a = 0.5; the `scaleToEnergy` test is titled
    "solutions map to solutions" but never integrates; λ is not checked for a = 2.

### coords/shape.ts
- **What:** Montgomery's Hopf map in Jacobi vectors. |w| = I/2, and s3 > 0 means counterclockwise 1→2→3.
  - Im Z1 Z̄2 = 2√(μ1μ2) Δ was checked by hand. [read]
  - B12 = (−1, 0, 0); E3 = (1, 0, 0) for equal masses.
- **Bug:** finding 1. [rerun] The gauge puts Z1 real; near B12, Z1 → 0 and Z2 = |w|(s2 − i s3)/Z1 loses
  the size.
  - The loss is erratic, set by rounding: at 1+s1 = 1e-12 it is 1.1e-4, at 1e-14 it is 8.6e-10.
  - The shape still round-trips to about 2e-9.
  - Only B12 is affected, since it is the gauge's singular point.
- **Tests:** good, but nothing near B12, and only one generic triangle.

### coords/syzygy.ts
- **What:**
  - Δ and its rate.
  - The middle body: the one not in the farthest pair.
  - The line angle.
  - `SyzygyDetector` wraps `EventLocator` with a slope.
  - A start with |Δ| ≤ 1e-12 d²_max counts as collinear.
- **Tests:** convincing for the figure-eight: 6 syzygies at kT/6, the word (abc)(abc), alternating
  directions. The Šuvakov word test is self-consistency only, not against the published words.

---

## 5. src/ics, src/refine, src/sections

### ics
- **brake.ts:** correct apart from finding 1. [read]
- **free-fall.ts:**
  - The start is the triangle (−½, 0), (½, 0), (x, y) at rest, centred, then scaled to the energy.
  - The docs say times scale by λ^{3/2}, which holds only for a = 1, but the function accepts any exponent.
- **free-fall-symmetry.ts** (since 2026-12-03 `coords/anosova.ts`, decision 6):
  - The census triangle is x ≥ 0, y ≥ 0, (x+½)² + y² ≤ 1, which means r23 ≤ r13 ≤ r12. [read]
  - Fold: sort by opposite side, apply the similarity, mirror if needed.
  - Unfold: un-mirror, then invert the similarity, which is the right order.
  - It is for equal masses only, which is not enforced; it is used only with them.
  - Its tests convince, including the dynamics: the word of a point equals the relabelled word of its fold.
  - That dynamics test never asserts that the words reach the 15 letters it compares (today they do). [ran]
  - Fold = identity exactly on the domain predicate: 0 mismatches in 200 000 points. [ran]
- **initial-conditions.ts:** the kinds are Cartesian, collinear-vertical, Šuvakov, Li–Liao free-fall and
  collinear, Simó, and Janković Jacobi.
  - The Jacobi transform was checked by hand. [read]
  - Sources are cited in the data files.
  - The number parser takes "" and " " as 0, and "0x10" as 16. No data file contains these. [ran]
  - Tests: every file parses; E, J and P per paper; closure after one period.

### refine/brake-orbit.ts
- **What:** Newton for brake orbits.
  - Unknowns (x, y, τ); equations ṙ_ij(τ) = 0. These are equivalent to rest because P = 0 and J = 0
    force ω = 0. [read]
  - ∂/∂τ is analytic and correct; ∂/∂x and ∂/∂y are by central differences.
  - The step is a Householder least-squares solve with halving.
  - `restReturns` finds the maxima of I by Lagrange–Jacobi, Ï = 4K − 2aU.
- **Tests:** 4 Li–Liao orbits stay put; quadratic convergence; with and without regularization agree.
- **Gap:** the collinear mode (unknowns (x, τ), least squares) is never tested. It converges on the 3-4-2
  orbit: residuals 3e-2 → 2e-5 → 6e-10 → 3.5e-14, back to X0 to 2e-15. [ran]
- **Smaller points:**
  - `restReturns` defaults to tolerance 1e-12 while `BrakeOptions` documents 1e-13.
  - A second, unused integrator is built.
  - Each Newton iteration integrates once more than needed.
  - Used only by tests and slop.

### sections/figure-eight.ts
- **Setup:** Simó's normalisation: m = ⅓, h = −½, start on the Euler line. K and U were checked by hand.
  [read]
- **The map:** the 6th return to every syzygy. Its coordinates are invariant under rotating the state
  (≤ 2.2e-16). [ran]
- **Constants:** consistent with the Chenciner–Montgomery eight under the mass and energy scaling.
  `SIMO.E.period` is truncated by 9e-15 (it is used only as tMax). [read]
- **Tests:** at the tested returns the syzygy line is the x-axis again, so the tests cannot see a wrong
  rotation in `sectionCoords`; the collision and escape stops are untested.

### sections/brake-342.ts
- **Setup:** masses 3, 4, 2 with E = −M^{5/3}/2, which makes the time unit the crossing time. Ivan's H1
  period agrees with his crossing-time period to 3e-16. [ran]
- **The map:** to maxima of I, in coordinates z = −½ + w/u and its derivative. The algebra is correct.
  [read]
- **Tests:** convincing.
- **Smaller points:** the provenance comment points to `floquet/ivan-342.json`, which lives in slop/.

---

## 6. Conventions to fix in one place

- Body names: the figures call the free body m1 and the axis bodies m2, m3; the code calls the free
  body 3 (figures/shape-space.ts:3).
- The covering-space example (`examples/covers`) uses another chart,
  ζ = (√3/2)(q_a − q_b)/(q_c − mid), and a sphere with the collision at the south pole. `ThreeBodyShape`
  puts B12 at (−1, 0, 0).
- Event `direction` and `scan`'s ordering for backward runs (§2).
- Zero total momentum: the regularizations assume it and the steppers ensure it, but direct callers of
  `fromCartesian` must ensure it themselves.

---

## 7. compute/src (Julia ThreeBody core)

The core's mathematics is correct where checked [read]:
- the Cartesian equations and energy;
- the Levi-Civita pair chart, including two sign flips in the code that cancel;
- the pair energy χ, re-derived from the Jacobi split of H;
- the chart switching rule, the same as the TypeScript one;
- the fixed-time correction ∇y|_t = ∇y|_τ − ẏ ∇t, re-derived from y(t, p) = Y(τ(t, p), p).

The test suites are strong (section 4.3 of the audit). The findings are at the edges of the contract:
derivatives, masses, and the sign of tend.

### Findings, ranked
All four bugs were demonstrated, and each demonstration was rerun independently. **All four are fixed
(2026-12-03), each with a test that failed before the fix; see verification-audit.md, end of step 4.3.**

| # | Finding | Where | How known |
|---|---|---|---|
| J1 | A run that hits `maxsteps` inside a chart, with no observer, returns derivatives that are not at fixed time: off by 7.43 in the demonstration. The values are right. The fixed-time correction is applied only when an observer ran, or at a chart switch. This contradicts the docstring. Fix: correct when `!corrected`, as the switch branch already does. | compute/src/engine/run.jl:158–161 | [rerun], and the branch read |
| J2 | Derivative seeds that move the centre of mass pass `check_start`, which checks values only. The chart then drops the motion: ∂/∂q1x is off by exactly m1/M = 0.5, and ∂/∂v1x by t·m1/M = 1.0, with status :ok. Fix: `check_start` checks the partials too. The escape study centres its starts in Dual arithmetic, so it is probably unaffected; unchecked. | compute/src/threebody/levicivita.jl:166–175 | [rerun] |
| J3 | A pair containing a zero mass can enter a chart, which divides by m_pair = 0. Masses (1, 1, 0) with the test particle near body 1: Vern9 gives :method_failed at t = 0. Taylor in double **throws**: an error raised while opening a Taylor leg, or at the start of a landing `flow`, is outside the try/catch added on 2026-12-03. So "failures are statuses" has a hole. | levicivita.jl (`select_chart`); taylor.jl:66–73 | [rerun] |
| J4 | A negative `tend` returns :ok with a wrong state under Vern9 with charts: errors 0.021 at tend = −1 and 0.57 at tend = −3. The plain equations get it right, and Taylor gives :landing_failed. The chart landing assumes the bracket [0, Δstep]. Fix: refuse tend < 0 (tend = 0 works). | run.jl:176–191 | [rerun] |

### The open observation from step 4: plain-equation derivatives through a close approach
Resolved [ran]. Step control is not the cause: DiffEq's norm for Duals includes the partials, and the run
with derivatives takes 10 679 steps against 7 732 without.

The cause is that fixed-time sensitivities pass through enormous values and cancel back:
- at r_min ≈ 6e-8, |∂v/∂p| peaks at 1.8e14, and the final derivatives are O(1);
- error control relative to each component leaves absolute errors of about tol × peak, and they survive
  the cancellation;
- the error jumps across the encounter, from 1.9e-18 to 1.3e-8;
- it scales with tol: 1.6e-7, 1.1e-5 and 1.3e-3 at tol 1e-22, 1e-20 and 1e-18.

In a chart the derivatives are carried at fixed τ, where they stay moderate, and the large −ẏ∇t term is
added only when reporting. This is the strongest argument for the chart and fixed-time design, and it
belongs in its decision record.

### A weak truth
The test of double-double derivatives through charts ("run 4" in compute/test/slow/run.jl) checks them
only to 2.3e-13. Its truth is central differences of plain double-double runs, which is good to only
about 2e-12, and it is limited by noise, not truncation:
- h = 2⁻²⁵ gives 1.6e-11;
- Richardson extrapolation doesn't help.

Vern9 and Taylor double-double chart runs agree with each other to 4.4e-24 [ran]. So the runs are about
11 orders better than the test can show. Closing the gap needs a plain truth in higher precision, for
example Taylor in BigFloat.

### Contracts and API [read]
- **The README is stale.** It gives `run_to(method, y0, masses, …)`, but the code takes the plain
  equations. It and cartesian.jl:7 list Feagin12, which is not in the code.
- **Undocumented limits:**
  - Nested Duals (second derivatives) are unsupported.
  - A zero mass is documented as allowed only for the third body, but nothing enforces it.
  - `check_start` is defined only for `PlainEquations`. Other right-hand sides skip the check and then
    fail with a MethodError.
- **Taylor's two changes to package internals are type piracy:** `_exact_step` for Double64, and
  `_norminf` for Duals. They change TaylorIntegration's behaviour for any code loaded in the same session.
  They are tested (taylorchanges.jl), but they would be worth a line in the README.
- **Chart landing:** it sets t = tend, but the values are at the clock time tend + miss. With the escape
  study's tmax = 1000 in double, the offset can be up to 3.6e-12; `fix_time!` could remove it from the
  values. Minor.
- **Smaller points:**
  - `maxsteps` can be exceeded by one at a chart switch.
  - The observer in a plain leg receives the integrator's own array, which it could mutate.
- **Dead code and test-only options:**
  - Dead: the 3-argument `fix_time!` (fixedtime.jl:25).
  - Test-only options in the library: `fixed_time = false`, and `TaylorSeriesMethod(order, parsed = false)`.
- **Generic exported names:** `select`, `current`, `flow`, `clock` and `value` may clash with user code.
- **Duplicates in the tests:**
  - `side(i, j)` is written twice in the library.
  - `time_error` appears in both collision.jl and failures.jl.
  - There are two LCG generators.
  - `loop 1` repeats `run 1` exactly (the same measurement, 8.769e-14).
- **Performance:** Vern9 is effectively allocation-free. Taylor builds a new integrator per leg and per
  landing trial, about 60–100 KB each. Minor. [ran]

### Decisions for Steve (Julia)
9. ~~Fix J1–J4 as one sub-step, each with a test that fails before the fix?~~ Done 2026-12-03.
   - J1: correct at the step limit.
   - J2: `check_start` checks the partials.
   - J3: refuse a zero-mass pair in a chart, and bring the leg opening and the landing start inside the
     try/catch.
   - J4: refuse tend < 0.
10. Build the higher-precision truth for the double-double chart derivatives?
11. Write the close-approach explanation into the fixed-time decision record, and update the README?

---

## 8. Consolidation

### The Anosova domain (named in step 5)
Done 2026-12-03 (decision 6). What follows is the reading, with the paths and line numbers of that day.

All the copies that can be run agree [ran]:
- `foldFreeFall` against the figures' `fold`: points agree to 8.3e-16, and the relabelling agrees on
  200 000 of 200 000 points.
- The census sphere's plane ↔ shape round trip: 4.5e-15.
- brake-342's coordinates equal the fold's similarity exactly.

The copies:

| Piece | Copies |
|---|---|
| membership `inDomain` | figures/lib/census.ts:17, examples/free-fall/main.ts:94, examples/integrator-comparison/main.ts:153, test/free-fall-symmetry.test.ts:15; none in src |
| boundary drawing | examples/free-fall, examples/integrator-comparison, viz/decay-map-view.ts:199, figures/shape-space.ts:39, figures/cylinder-map.ts:75,114 |
| clamp inside, edge distance | viz/census-coloring.ts:37, viz/census-plane.ts:169 |
| similarity z = −½ + (q_c − q_a)/(q_b − q_a) | src/ics/free-fall-symmetry.ts (twice), src/sections/brake-342.ts:33, viz/census-sphere.ts:37, figures/lib/shape-disc.ts:61, the test |
| fold | src `foldFreeFall`, figures/lib/shape-disc.ts:51 |
| permutation tables | src `COPIES`, viz/census-coloring.ts:26, figures/lib/word-map.ts:16 (paper names), the test |
| the unscaled start (−½,0,½,0,x,y) | src/ics/free-fall.ts:19, initial-conditions.ts:112, viz/census-sphere.ts:32, examples/drop, examples/regularization (3×) |

Proposal: `src/coords/anosova.ts`, holding:
- `inDomain`;
- the boundary as a polyline and as arcs;
- the similarity map (`planeOfTriangle`);
- fold and unfold, moved from ics;
- the permutation index;
- plane ↔ shape-sphere.

It would be tested against the present copies before they are replaced.

### Others
- `signedArea` twice (coords/shape.ts:65, coords/syzygy.ts:31).
- "Maxima of I" by Lagrange–Jacobi twice (refine/brake-orbit.ts:236, sections/brake-342.ts:58; the second
  hard-codes a = 1).
- The bookkeeping of the two physical-time steppers (§3).
- The complex square root twice (§3).
- `maxAbsDiff` in 3 test files.

### Exports not used outside their module, tests or slop
- integrate: the 150 tableau constants; DOP853's tuning options.
- regularize: `sAtTime`, `landAtTime`, `landedAt`, `CenterOfMassMotion` and `RegularizedSystem` (internal);
  `chooseChart` (tests only); `DEFAULT_THRESHOLDS` and the `thresholds` option.
- model and coords: `hopf`, `areaToW3`, `signedArea` (the method), `eulerPositions`, `forceFunctionAndForces`,
  `momentOfInertia`, `middleBody`, `syzygyWord`.
- slop only: `shapePotential`, `brakeState`, the four `refine` exports, `SIMO_DATA`, `makeStepper`, `TAU0`.

Some of these are library surface on purpose (`hopf`, `brakeState`, `refine`). This is Steve's call, not
a cleanup to do blind.
