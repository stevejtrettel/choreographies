# Verification standard: what a numerical module is tested for

Date: 2026-12-02. Status: accepted (refactor plan, step 4.1). Applies to the two
libraries, `src/` and `compute/src/`. The audits in steps 4.2 (TypeScript) and 4.3 (Julia) measure
each module against it.

Most of this is written down from what the two test suites already do; the examples name existing
tests.

## Decision

### General rules, for every test

1. **The truth is independent of the code tested.** In order of preference: a closed form (Kepler's
   equation, the exact solutions in `test/helpers/ode-problems.ts`); a computation at higher precision
   by a different path (the double-double Taylor references in `compute/test/`); a different
   formulation (regularized against plain; Lemaître against switching Levi-Civita; TypeScript against
   Julia); finite differences, for derivatives. A value saved from the code itself only detects
   change, and is labelled so (`test/cross-language.test.ts`).
2. **Every comparison has a stated bound, and the bound has a reason:** from theory (an order, a
   tolerance), or measured with a margin. A measured bound has the measurement and its date next to it
   (as in the header of `compute/test/fast/crosslanguage.jl`). Default margin: about 10× the measured
   value.
3. **A test can fail.** A fix or a guard comes with a case that fails without it, shown by removing it
   on a copy (`compute/test/fast/taylorchanges.jl`). A check that could be too weak to notice anything
   is shown to catch a deliberate error ("the checker detects a 1e-12 relative error in one
   coefficient", `test/dop853-coefficients.test.ts`).
4. **Chaotic runs: test what is stable.** Where a 1-ulp change of the start moves a result, the test
   checks only what such a change leaves alone (the escape study's outcome and body), or compares
   with a reference at higher precision with a bound that allows for it. Never an exact value of a
   sensitive quantity.
5. **Packages are not tested, our use of them is.** For a package (DiffEq's Vern9, TaylorIntegration),
   the tests cover our changes to it (T1–T3) and that our use gives right answers on problems with a
   known truth.

### What each kind of module is tested for

| Kind | Must be covered |
|---|---|
| **Integrators we implement** (DOP853, RK4) | The coefficients satisfy the order conditions. Observed global order on a problem with an exact solution. The interface contract: landing exactly on a limit, dense output (order, exact at the step ends), rewind, failures reported with the last good state. Forward then backward returns to the start. |
| **Integrators we use** (Vern9, Taylor) | Accuracy at the tolerances we use, against a closed form; with derivatives, the derivatives too. |
| **Equations of motion** | The right-hand side against an independent form (the gradient of the force function by finite differences; two-body motion against Kepler). Energy, momentum and angular momentum conserved along a solution. Invariance under rotation and translation. |
| **Changes of coordinates, charts** | Round trip. What should be invariant is. Rates in the chart against rates in the plain coordinates. |
| **Regularizations** | Agreement with the plain equations at the same physical time where those work. Through a collision where they do not, with symmetry and energy kept. Two regularizations agree with each other. |
| **Derivatives** (Julia) | Against a closed form, or central differences at higher precision, with a check of the difference step (two steps agree). |
| **Events and sections** | Located times against a closed form or to dense-output accuracy. Counts and order on a known orbit (six syzygies per period of the figure-eight). |
| **Known orbits and data** | What the source states: period, closing, symmetries, energy and angular momentum. |
| **The two libraries together** | The cross-language fixture (step 3.6). |

### Where it is written

Each test file's header says what its truths are and, for measured bounds, what was measured and when.

## Open questions

Accepted with these open; the audits (steps 4.2, 4.3) go by the rules above until they are answered.

1. **Should TypeScript tests record measured values?** Julia writes every measured value and its bound
   to `output/compute/tests/`; TypeScript tests only pass or fail, with some measurements in comments.
   (a) No: comments where a bound was measured are enough. (b) Yes: a small helper writes a log under
   `output/`, like Julia's.
   **Settled 2026-12-02: (a).** A TypeScript test writes a measured bound's measurement and date as a
   comment next to it; no log.
2. **Do studies fall under this standard,** or only the two libraries? (The escape study's tests
   already test only stable quantities, rule 4, since step 3.4.)
3. **Bounds from theory or from measurement?** Settled as drafted (rule 2): theory where there is one,
   otherwise measured with a margin of about 10×.

## Why

- A test whose truth comes from the code under test can only show that the code agrees with itself.
- A bound without a reason cannot be judged: too loose hides errors, too tight breaks on harmless
  changes.
- Chaotic results move with rounding; testing them exactly makes the tests fail on harmless changes
  and teaches us to ignore failures.

## Consequences

- Steps 4.2 and 4.3: a table per library listing each module, what this standard asks of it, the test
  that covers it, and the gap. Gaps are filled one at a time.
- New modules come with tests to this standard.
