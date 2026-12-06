# compute/ — the Julia library

**Status: design, being carried out (refactor plan, step 3).** Done (2026-12-02): the package is
`ThreeBody`, and the escape-map code is its own package `Escape` in `compute/studies/escape/` (step
3.3, part 1); the home-rolled DOP853 is removed (part 2); the engine and the three-body model are in
separate folders, and the run loop takes the equations and the regularization as arguments (part 3);
the equations are written once, in the restricted form, and Taylor's copies are deleted (part 4, §4
"One set of equations"); Taylor carries the changes T1–T3, each with a test that fails without it
(part 5, §4 "Done (part 5)"); one derivative type, ForwardDiff (step 3.4, §5); output under
`output/compute/` (step 3.5, §7); tests across the two languages (step 3.6, §7). Not yet done: everything else below that differs from the code. Once the open questions
(§8) are answered, the settled parts become a decision record and this file becomes the library's
README.

`compute/` is for computation that the live TypeScript library (`src/`) cannot do: long runs, precision
beyond double, and derivatives carried through every step. It never calls TypeScript. The two libraries
meet only through files and through tests that make them agree.

## 1. Requirements (confirmed by Steve, 2026-12-02)

Taken from the escape engine's records (`docs/plans/escape-engine-brief.md`, `escape-wedge.md`). The
core must integrate the planar three-body problem:

| | Requirement | Why (from the records) |
|---|---|---|
| R1 | **Double precision with derivatives**, fast | Large maps: 2.2 million starts at lattice level 11 in about 43 min on 18 threads |
| R2 | **Double-double** (~32 digits) | Checking double results; deciding starts double cannot |
| R3 | **48–64 digits** | Hard starts: 64 digits resolved 55 of ~100 starts that double-double left open |
| R4 | **Derivatives in every precision** | Stretch and the derivative gate; checked against differences of independent runs |
| R5 | **Close encounters** through regularizing charts | Switching Levi-Civita: 2–9× faster and 40–1,400× more accurate in double than the plain equations |
| R6 | **Every result checkable** against independent truths | Kepler's equation, closed forms and differences in 256-bit, independent runs |

Not required now: more than three bodies (the core is three-body; `src/` is N-body), other
regularizations, other force laws.

## 2. Scope: the library, and its uses

`compute/` is the library: an engine for integrating ODEs with regularizing charts, at high precision
and with derivatives, and one model, the planar three-body problem (more bodies are hoped for later).
The package is `ThreeBody` (decided 2026-12-02). Engine and model are kept in separate files, so the
engine can become its own package when 4- or 5-body work starts.

Work that *uses* the library to answer a particular question (a map, a picture, a survey) lives in its
own folder, `compute/studies/<name>/`, and nothing in the library depends on it. There will be many.
The escape-map code is the first, and only that: one early use.

| Today (`compute/src/`) | Goes to | What it is |
|---|---|---|
| `cartesian.jl` | core, rewritten | the three-body equations (in the restricted form, §4), energy |
| `regularization.jl`, `levicivita.jl` | core; `levicivita.jl` rewritten | the chart interface; the switching Levi-Civita charts (equations in the restricted form, §4) |
| `run.jl`, `fixedtime.jl` | core | the run loop; derivatives at fixed time |
| `integrators/common.jl`, `integrators/vern9.jl` | core | library integrators behind the method interface |
| `integrators/taylor.jl` | core, rewritten | the library Taylor with three documented changes, T1–T3 (§4) |
| `numbers.jl`, `forwarddiff.jl` | core, merged into `engine/numbers.jl` (done, step 3.4); the home-made `Dual` removed | `value`, `derivs`, `basetype` for plain and ForwardDiff numbers (§5) |
| `tableau.jl`, `dop853.jl`, `data/dop853.txt` | **removed** (2026-12-02) | home-rolled DOP853; no run path used it (§4) |
| `startmap.jl` | `studies/escape/` for now | shape disk → triangle at rest; may become core initial conditions (§8) |
| `names.jl`, `escape.jl` (now `escape_quantities.jl`), `stretch.jl`, `labels.jl`, `verdict.jl`, `runner.jl`, `refine.jl` | `studies/escape/` | lattice names, escape detection, verdicts, the runner, subdivision |

## 3. Interfaces

Three, already present in the code and kept:

**Equations.** A right-hand side `eq(dy, y)`, autonomous, in a known type (`PlainEquations` for the
Cartesian equations, `ChartEquations` for a Levi-Civita chart), so an integrator can recognise it.

**Charts** (`regularization.jl`). A regularization says which chart a state belongs in and provides each
chart's equations and conversions:

```
plain_chart(reg)                            the chart named "plain" (Cartesian, time as variable)
select(reg, y, current, plain)              the chart the Cartesian state y should be in
chart_equations(reg, chart, y, t, masses)   -> (eq, w0)
cartesian!(y, eq, w)   clock(eq, w)   clock_rate(eq, w)
```

**Methods** (`run.jl`). An integrator is anything with:

```
leg = open_leg(method, f!, y0, tol)    start a leg at y0 (independent variable 0)
advance!(leg) -> Bool                  one accepted step; false if the method gave up
elapsed(leg), current(leg)             the independent variable and state reached
flow(method, f!, y0, Δ, tol)           the state after exactly Δ
reopen!(leg, method, f!, y0, tol)      optional: a new leg reusing storage
```

`run_to(method, y0, masses, tend, tol; regularization, observe)` drives any method through any
regularization: chart changes, landing exactly on `tend` (Newton on the step inside a chart), and the
fixed-time correction of derivatives.

## 4. Integrators

The rules:

1. **One interface.** Every integrator is a method in the sense of §3. Nothing integrates around it.
2. **Standard methods, used as published, except for documented changes.** A library integrator is used
   through the library's public interface. A change to its behaviour is allowed only when a test shows
   the library gives a wrong answer without it. Each change is listed with its reason and its test
   (for Taylor, below), and is reported upstream.
3. **One set of equations.** The equations of motion are written once (`cartesian.jl`, `levicivita.jl`)
   and every integrator uses that one definition. They are written in the restricted form the Taylor
   library's fast path needs (§4, "One set of equations"), so no integrator needs its own copy.
4. **Every method tested** against the independent truths of R6, in every precision it serves.

The methods:

| Precision | Method | Role |
|---|---|---|
| double | **Vern9** (OrdinaryDiffEq, through `integrators/common.jl`) | the main configuration (R1) |
| double-double and above | **Taylor** (TaylorIntegration's `TaylorMethod`, with changes T1–T3) | the main method at high precision (R2, R3): its order grows with the digits, ~30 at 1e-28 and ~70 at 1e-60, where a fixed-order method's step count blows up |
| double-double | **Feagin12** (OrdinaryDiffEq, same adapter) | independent cross-check of Taylor; within ~1.5× of it in the 2026-11-23 pilot |

**Removed (2026-12-02):** the home-rolled DOP853 (`dop853.jl`, `tableau.jl`, `data/dop853.txt`, its
coefficient test, and `cartesian_system`, the right-hand side in the form its stepper took). It tied the
library's in double, was ~5× slower than Taylor in double-double, and no run path used it. It stays in
history: the last commit with it is `bc3f91e`.

### Taylor: the library, with three documented changes

**Why Taylor needs changes when Vern9 does not.** Vern9 checks its work after every step: it compares
two answers of different order, and redoes the step if they disagree by more than the tolerance (with
ForwardDiff numbers, the derivative parts count in that comparison). Taylor decides *before* it steps:
it builds the Taylor series of the solution at the current point, picks the step length at which the
series' last coefficients say it is still accurate, takes the step, and never checks afterwards. So
everything depends on the step length being chosen from the right series. All three changes are
about that, or about landing exactly at the end.

Measured on 2026-12-01 and 2026-12-02 with TaylorIntegration 0.18.20 and OrdinaryDiffEqCore, driven
one step at a time (`init` + `step!`), as the run loop does. First on a two-body Kepler orbit against
a 256-bit reference (the table below), then on the three-body and Levi-Civita equations (next
subsection).

| Change | Without it (measured) | What the change does |
|---|---|---|
| **T1. First step of a leg** | Stepping one step at a time, the first step length comes from the solver library's generic guess, not from the Taylor series. Taylor never rejects a step, so a bad guess goes through silently. On an orbit of eccentricity 0.999 started at its closest point, the guess was 4.5e-5 where the series gives 6.0e-6, and the state after that step was wrong by about 5,000 times its size. The library's own `solve` does this right, but it cannot be stepped one step at a time. | Sets the first step from the series, by the library's own rule (`stepsize`), as its `solve` does. |
| **T2. Landing on the end time in double-double** | The library makes `t + step` exactly representable with a check (TwoSum) that assumes correctly rounded addition. Double-double addition is not correctly rounded, so the check can fail every time and the library stops with an error: on 5.5% of 10⁶ random double-double inputs, and in a real run landing at 2π. | For `Double64` only: the step is cut so as not to pass the end time, without the exactness check. |
| **T3. Derivatives in the step rule** | With ForwardDiff numbers, the step rule measures each coefficient by its value only. The derivative's series can converge more slowly, and nothing notices. Circular orbit, one period: derivative error 2.6e-5 at tolerance 1e-12 (2.4e-10 at 1e-16), while the state is accurate to the tolerance. | A dual's size for the step rule counts its derivative parts, as DiffEq's error measure does for Vern9. Measured: derivative error 3.1e-13 at 1e-12 (4.8e-14 at 1e-16). This matches Vern9 (3.0e-13) and the library's own derivative carrier, jet transport (3.6e-13). Cost: 13 steps instead of 4. |

Each change lives in one short, commented place in `integrators/taylor.jl` and has a test that fails
without it (`test/fast/taylorchanges.jl`; see "Done (part 5)" below). None is reported upstream yet.
When the library fixes one, the change and its test are removed together.

Removed (part 5): the old fix for the step length with derivatives. With T3 the step length is a
plain number anyway.

**Done (part 5, 2026-12-02).** `taylor.jl` has T1, T2 and T3. Each test was checked by running it
on a copy of the library with that one change removed:

| Test (through `run_to`, plain equations) | with the change | change removed |
|---|---|---|
| T1: e = 0.999 from pericentre to t = 10⁻³, position error | 1.1e-17 (double), 4.9e-33 (double-double) | 4.2e4, 1.1e8; no error raised. The T2 rows fail too (1e-17): the landing also starts with a first step |
| T2: double-double, landing on 8 end times, without and with derivatives | all land, error ≤ 1.3e-29 | stops with "no exact step found" |
| T3: two equal masses on a circular orbit, d(position)/d(starting speed) after one period, relative | 2.6e-14 (double, tol 1e-12), 1.3e-31 (double-double, tol 1e-28) | 1.2e-10, 6.1e-29 |

Found while writing them:

- **T2 is now needed with derivatives too.** The package's step is whatever type the size measure
  gives. Before T3 that was a dual with derivatives, which took the package's generic landing rule.
  With T3 it is a Double64, which takes the TwoSum rule T2 replaces (read in the source; the T2 test
  with derivatives passes on the library without T3 and is there for this case).
- **The direction of the derivative matters for T3.** Derivatives with respect to the size of the
  circular orbit (which keeps it circular) are as accurate without T3 as with it (two equal masses,
  one and three periods: ≤ 9.1e-15 in double, ≤ 1.8e-30 in double-double without; ≤ 3.5e-14 and
  ≤ 1.5e-30 with). Derivatives with respect to the starting speed (which makes it eccentric)
  are not (table). The Kepler probe of the table above also used the speed and still gives 2.6e-5.
- **Without T3 the package fails on a body at rest.** With ForwardDiff numbers, a component whose
  Taylor series is exactly zero (masses (1, 0, 0): body 1 feels no force and stays at rest) makes the
  package's `stepsize` fail its own type check (`typemax` of a dual is a `Float64`). With T3 the size
  is a plain number and the case runs.
- **Results:** Taylor without derivatives and every Vern9 result are bit-identical to before (the
  escape sample). Taylor with derivatives changes by T3; no production result used it (see "Past
  results" below).

### Taylor on the three-body equations (2026-12-02)

**Test problem.** The Pythagorean problem: masses 3, 4, 5 at rest at (1, 3), (−2, −1), (1, −1). Bodies
2 and 3 pass within 0.0097 of each other at t ≈ 1.879. Four legs:

- **A**: plain equations from rest to t = 1.7, before the encounter (a smooth leg);
- **B**: plain equations from rest to t = 2.2, straight through the encounter;
- **C**: the Levi-Civita chart of bodies 2 and 3, from the state where the run loop would switch into
  it (ρ₂₃ ≈ 0.1, t = 1.8522), for Δτ = 0.573, through the encounter;
- **D**: plain equations, a leg started just before closest approach (t = 1.879, span 0.001): a
  stress case for the first step.

Run in double (order 20, tolerance 1e-15), double-double (order 30, 1e-28) and 64 digits (`BigFloat`
at 213 bits, order 70, 1e-60). Each with and without a ForwardDiff derivative (with respect to the
first component of the start), on the general and the fast path, with the changes switched on one at
a time. The equations come from `cartesian.jl` and `levicivita.jl`, without loading the package (which
installs today's changes). Reference: 340-bit runs (about 102 digits) at two settings, agreeing to
1e-86; derivatives by central differences in the same arithmetic. Errors are relative to the largest
component.

**T1 is needed, and on ordinary legs too.**

| Value error | without T1 | with T1 |
|---|---|---|
| D, leg started before closest approach: double | 1.3e4 | 2.4e-14 |
| D, double-double | 3.0e6 | 4.8e-30 |
| D, 64 digits | 3.6e15 | 2.1e-62 |
| C, an ordinary chart leg, 64 digits | 3.3e-54 | 1.2e-62 |
| C, double-double (with derivatives) | 2.8e-29 | 4.6e-31 |

No error is raised in any of these. Every chart switch starts a new leg, so this affects real runs.

**T2 is needed in double-double without derivatives.** Without it, every double-double leg without
derivatives stopped with the landing error (with T1 on: A, B, C and D; without T1: A, B and C). With
ForwardDiff numbers the failure cannot occur: the step length is then a dual, so the library falls back
to its generic landing rule (`_exact_step` for `Real`), which is what T2 does (read in the source and
seen in every run with derivatives).

**T3 matters much less here than on Kepler.**

| Derivative error | without T3 | with T3 |
|---|---|---|
| A, smooth leg, double-double | 1.1e-28 | 7.1e-29 |
| A, 64 digits | 3.0e-60 | 8.7e-61 |
| C, chart leg, double-double | 2.5e-29 | 2.1e-30 |
| C, 64 digits | 9.2e-61 | 2.2e-62 |
| B, plain through the encounter, 64 digits | 3.3e-57 | 3.5e-58 |
| B, plain through the encounter, double-double | 3.8e-27 | 4.8e-26 (worse) |

Without T3 the derivatives were near the tolerance in every case except B. On Kepler they were 10⁸ off.
A likely reason, not tested: on the circular Kepler orbit Taylor took very long steps (a third of a
period), where the derivative's series lags the value's; here the steps are short. T3 costs 0–20% more
steps (B: 153 → 180 in double-double). Kept because the step rule should see everything it is meant
to control.

*Open:* in B in double-double, T3 made the derivative worse. Not explained. A guess, not checked:
rounding error dominates there (plain equations through a close encounter) and T3's extra steps add
more of it. B is the case the charts exist to avoid.

**Double precision, plain equations through the encounter (B):** value error 1e-12 and derivative
error 1e-10 to 9e-10 at tolerance 1e-15, with or without the changes. This is the plain equations
losing digits at a close encounter, not Taylor; the chart leg C keeps 1e-16 and 1e-15.

**The fast path.** The library's `@taylorize` fast path needs the equations rewritten in a restricted
form. Today's copies in `taylor.jl` (both the plain and the chart equations) gave the same errors as
the general path, to within rounding, in every case above, with and without derivatives. Speed, three
bodies: about 10× faster in double-double and 20–28× at 64 digits (B at 64 digits with derivatives:
58 s general, 1.9 s fast). On Kepler: 1.4×, 4.7× and 5×. The catch, today's second copy of the
equations, is removed below (one set of equations).

**Decision (2026-12-02): the fast path is used, with one set of equations.** See the next subsection.

**Not covered by these probes:** a whole run through `run_to` with chart switching (only single legs);
`Float64x4` (64 digits were `BigFloat`); derivatives in more than one direction.

### One set of equations (2026-12-02)

**The problem (solved in part 4, below).** The fast path needs the equations in a restricted form. The
old `cartesian.jl` and `levicivita.jl` were not in it, so `taylor.jl` held hand-written copies (`plain_parsed!`,
`chart_parsed!`): a second set of equations of motion. A typo in a copy would have made Taylor integrate
different equations from Vern9.

**The restricted form** (TaylorIntegration's documented limits): every operation takes two operands,
`(a + b) + c`; no updating operators (`+=`) and no `x = x + y`; no broadcasting; array sizes fixed when
the code is written; no field access such as `c.fi` (the macro crashes on it, measured), so constants
come in p and are named on the first line, with `local` (`local fi = p[1]; …`; the package's
documentation recommends it, and without it a Taylor step costs ~1.4× more, measured). The old
`cartesian_rhs!` was rejected as written (`+=`). A docstring cannot be attached to a `@taylorize`
function (the macro fails), so these functions are described in comments.

**Measured: one function in that form serves every integrator.** Both sets of equations were written
once in the restricted form, with named quantities and comments, written out body by body instead of
as a loop over pairs (the Julia core is three-body only).

| | Three-body (plain) | Levi-Civita chart |
|---|---|---|
| Agreement with today's equations (10⁴ random states) | 1–2 units in the last place, in double, double-double and 64 digits | the same |
| Fast path against general path on the same function | 1 unit in the last place | identical |
| Error against the reference (case C) | — | 1.6e-16, 4.6e-31, 1.2e-62 |
| Fast path speed-up | 6× double-double, 20× at 64 digits | 3× double-double, 14× at 64 digits |
| Vern9 with the same function | slightly faster than today's (0.11 ms vs 0.13 ms; also with derivatives) | not measured |

(The chart function with derivatives and with Vern9: measured in part 4, below.)

**Decision (2026-12-02).** `cartesian.jl` and `levicivita.jl` are rewritten as the single definitions,
in the restricted form, used by Vern9, Feagin12 and Taylor alike. `plain_parsed!` and `chart_parsed!`
are deleted. Consequences:

- **A convention:** these two files stay in the restricted form. A header in each says so and why.
  Breaking the form makes the macro fail when the package loads (measured for `+=` and field access).
- **The test** (`test/fast/taylorform.jl`): the Taylor series of the solution computed by the fast
  path and by the general path on the same function, at the same states (random states and states
  with a pair 1000× closer), for the plain and the chart equations, in double, double-double, 64 digits
  and double-double with derivatives. The series decides Taylor's step and is the step, so this is
  more direct than comparing a step. Required: the two series identical, except that with
  derivatives the derivative parts may differ by rounding (bound 1000 ulp; measured 44). A
  mistranslation by the macro would be wrong at order one. It adds ~13 s to the fast tests.

**Done (part 4, 2026-12-02).** `plain_rhs!` (cartesian.jl) and `chart_rhs!` (levicivita.jl) are the
only equations; `PlainEquations` and `ChartEquations` call them, and give them to Taylor through
`restricted_form` (engine/equations.jl). `plain_parsed!`, `chart_parsed!`, `cartesian_rhs!`,
`lc_rhs!`, `lc_forces` and `lc_monitor` are deleted (with `lc_monitor` went test row lc 2, the
pair's energy equation at a converted state; χ is still checked by row lc 3, the chart rates against
the plain rates). Measured:

- **Same operations, same order as the old `cartesian_rhs!` and `lc_rhs!`:** identical results to
  the bit on 9000 random states (plain) and 21000 (charts), in double, double-double and with
  derivatives. The escape code on 302 level-6 starts (Vern9, double, derivatives; with and without
  extras) gives result files identical to before in every column but seconds. Vern9's speed is
  unchanged (1.65 s for the 302 starts, before and after).
- **Fast path against general path:** identical series without derivatives in every number type;
  with derivatives, values identical and derivative parts within 44 ulp, both equally close to a
  213-bit series.
- **Taylor results changed slightly:** the old copies computed 1/r³ as `s^(-1.5)`, the single form as
  `1/(s·√s)`. On 31 starts (Taylor 28, double-double, tol 1e-22) the 19 escapes before t = 165 are
  unchanged in every written digit; later escapes changed by 1e-16 to 1e-9 (relative), growing with
  the length of the run. Of the three runs that last 460–1000 time units, two changed outcome or
  escaping body, and one stayed undecided with a different number of steps. These three are not
  determined at this precision: under the same equations, changing the tolerance by 25%, or scaling
  the start's positions by 1 ± 1e-22, changes their outcome too (the starts are at rest, so scaling
  the velocities does nothing).
- **Taylor is ~1.2× slower** (the 31 starts: 7.6 s before, 9.2 s after; per step in a chart 1.30×,
  plain 1.24×): `1/(s·√s)` is three series operations where `s^(-1.5)` is one. Writing the single
  form with `s^(-1.5)` would make Vern9, the main configuration, 2× slower (2.3× with derivatives),
  measured on the figure-eight.

**Past results.** Today's `taylor.jl` has T1 and T2 but not T3. No production result used Taylor with
derivatives: every map came from Vern9 in double with derivatives, and the one double-double Taylor
production run (`dd_sample.jl`) had derivatives off. Taylor with derivatives appeared only in
comparisons (`derivative_gate.jl`, `pilot.jl`, `regularization.jl`) and in the slow test
(`compute/test/slow/run.jl`), whose checks were too loose to see the T3 effect (the slow test accepts
three-body derivatives to 1e-8; the derivative gate's reference was good to about 3e-12).

Our own Taylor integrator (a version worked at 64 digits on 2026-11-20, `slop/julia/bench.jl`) is a
later experiment, in `slop/`, not part of the core.

## 5. Numbers and derivatives

- Number types: `Float64`; `Double64` (DoubleFloats) for double-double; a 48–64-digit type for R3
  (the 2026-11-20 work used `Float64x4` from MultiFloats; to be chosen).
- **One derivative type: ForwardDiff duals**, which the library integrators accept (done, step 3.4,
  2026-12-02). The home-made `Dual` and `carried()` are removed; the start map builds its starts with
  ForwardDiff directly.
- **Measured before deciding (2026-12-02).** On the 2000 random expressions of `test/fast/numbers.jl`
  (+ − × ÷ √), ForwardDiff's values are identical in every bit to plain arithmetic, in double and
  double-double, as the home-made `Dual`'s were (that row now runs on ForwardDiff). Its derivatives are
  as accurate, but rounded differently in some expressions (identical in 1283 of 2000 in double, 758 in
  double-double). In the start map, at all 2110 level-6 wedge points: values identical to the plain
  start (start map row 14 holds); derivatives within 2.7 ulp of the home-made `Dual`'s.
- **Effect on results.** Runs without derivatives are unchanged in every bit. Runs with derivatives
  change, because Vern9's step control includes the derivative parts: on 302 level-6 starts, 43 results
  are unchanged and the rest moved at the level described next; one start, (5, 11, −7), changed from uncertain
  to escaped.
- **How reproducible an escape result is (measured 2026-12-02).** These runs pass close encounters,
  which magnify a change in the start enormously. Moving one start coordinate, or one derivative seed,
  by one unit in the last place, with no other change, moves the step sequence and with it: the time of
  the call by up to a step (calm start: 6.173–6.188; a start called at t ≈ 186: by 0.8%), E* by about
  1e-6 (relative), the largest stretch by tens of percent, and in longer runs the syzygy count by a few
  (and sometimes the label). Outcome and escaping body did not change in any case tried. So escape
  times, E*, stretches and labels in the maps are meaningful only to about these levels; outcome and
  body are the reproducible results. The escape study's tests compare only those against recorded runs
  (times within 1–2%), since step 3.4; exact comparison of every bit is left to the before-and-after
  comparisons of a refactoring step.

## 6. Conventions

The conventions decision (`docs/decisions/2026-10-30-conventions-and-objects.md`) applies to the
mathematics unchanged:

- state `[q | v]`: `(q₁x, q₁y, q₂x, q₂y, q₃x, q₃y, then the velocities in the same order)`, as in `src/`;
- force function `U = Σ m_i m_j / r_ij > 0`, energy `H = K − U`, `m_i q̈_i = ∂U/∂q_i`;
- names follow Julia style (`snake_case`) and are descriptive in the same way. `potential` becomes
  `force_function`, since `U` is never called a potential;
- bodies are numbered 1, 2, 3 (Julia's indexing), where `src/` uses 0, 1, 2. Files exchanged with
  TypeScript say which.

## 7. Layout, tests, use

```
compute/
  Project.toml          package ThreeBody (the library)
  src/
    engine/             knows no particular system: numbers, the regularization interface, the run
                        loop, the fixed-time correction, derivatives, integrators/
    threebody/          the model: the plain equations (cartesian.jl), Levi-Civita charts (levicivita.jl)
  test/                 fast/ (every change), slow/ (end of each step)
  studies/escape/       one use of the library (the first of many), depending on it by path
    Project.toml  src/  test/
```

Julia itself then enforces the arrow: the library cannot load a study.

```bash
juliaup add 1.13 && juliaup default 1.13                 # once
julia --project=compute -e 'using Pkg; Pkg.instantiate()'
npm run test:julia                                         # fast tests (part of npm run check)
julia --project=compute compute/test/runtests.jl slow    # slow tests: the full integrator matrix
julia --project=compute/studies/escape -e 'using Pkg; Pkg.instantiate()'   # once, for the escape study
```

**Where results go (step 3.5, 2026-12-02).** Everything the Julia side writes goes under `output/compute/`
(git ignores `output/`):

- `output/compute/tests/`: the library's test logs (`fast.txt`, `slow.txt`), one line per case with
  the measured value and its bound;
- `output/compute/<study>/`: a study's results; its test logs in `output/compute/<study>/tests/`
  (the escape study: `output/compute/escape/tests/fast.txt`).

The library itself writes nothing, and the escape runner writes where its caller says. A study's driver
scripts write under their study's folder; a helper that gives that path is added with the first driver
promoted out of `slop/` (none yet). Not changed: the scripts in `slop/escape-engine-experiments/`, which
write to `output/escape-engine/` and `output/escape-maps/` (pinned to commit `d91c8a7`), and the first
line of the escape runner's result files (`# escape-engine run: …`), which the runner compares exactly
when it resumes a file, so renaming it would stop existing files from resuming.

**Tests across the two languages (step 3.6, 2026-12-02).** The TypeScript library integrates four starts
(the figure-eight; Li–Liao F1, unequal masses; Li–Liao F10, 16 chart changes; the run-loop tests' start,
through close approaches) and writes the final states to `test/fixtures/cross-language.txt`, with the
start states, so both sides begin from the same bits. `test/fast/crosslanguage.jl` checks them, and
Julia's own double run, against a double-double reference, each start with its own bound (measured
errors 4e-12 to 5e-9; bounds about 10× those). They compare solutions, not algorithms. The fixture is
written by `node scripts/cross-language-fixture.ts`; `test/cross-language.test.ts` fails when the file is
not what the script writes now, so a change on the TypeScript side cannot pass unnoticed: when it is
meant, run the script, then the Julia test.

**Cross-language tests.** TypeScript (`src/`, DOP853) integrates a few initial conditions and saves the
states as a fixture; the Julia core reproduces them to a stated tolerance. They compare *solutions*, so
they check the mathematics, not one copy of an algorithm against another.

## 8. Open questions

1. **Taylor: what is still open** (§4). T1–T3 are settled on Kepler and on single three-body legs.
   Open: why T3 made the derivative worse in case B in double-double; Taylor through a whole `run_to`
   with chart switching; `Float64x4`. (Decided: the fast path is used, with one set of equations, §4.)
2. **The 48–64-digit number type** (§5).
3. ~~ForwardDiff values bit-identical to plain arithmetic?~~ Yes, for the operations used; nothing depends on the old `Dual`'s derivative bits beyond the sensitivity of the runs themselves (§5).
4. **Does the start map belong in the core** as initial conditions (as `src/ics/` does for TypeScript),
   or with the study? Decided in the reading pass.
5. ~~The library's name.~~ Decided: `ThreeBody` (§2).
