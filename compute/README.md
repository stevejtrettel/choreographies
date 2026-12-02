# compute/ — the Julia library

**Status: design draft for review (2026-12-01).** This describes what the Julia core is to be
(refactor plan, step 3.1). The code still has the old shape: one package, `EscapeEngine`, with the core
and the escape study mixed together. Nothing below has been carried out yet. Once the requirements (§1)
are confirmed and the open questions (§8) answered, the settled parts become a decision record and this
file becomes the library's README.

`compute/` is for computation that the live TypeScript library (`src/`) cannot do: long runs, precision
beyond double, and derivatives carried through every step. It never calls TypeScript. The two libraries
meet only through files and through tests that make them agree.

## 1. Requirements (to confirm)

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

## 2. Scope: core and study

The **core** (`compute/`, package `Choreographies`) is what any three-body study could use. A **study**
(`compute/studies/<name>/`, its own package) uses the core and nothing uses it. The escape study is the
first.

| Today (`compute/src/`) | Goes to | What it is |
|---|---|---|
| `cartesian.jl` | core | the three-body equations, energy |
| `regularization.jl`, `levicivita.jl` | core | the chart interface; the switching Levi-Civita charts |
| `run.jl`, `fixedtime.jl` | core | the run loop; derivatives at fixed time |
| `integrators/common.jl`, `integrators/vern9.jl` | core | library integrators behind the method interface |
| `integrators/taylor.jl` | core, rewritten | the library Taylor with three documented changes, T1–T3 (§4) |
| `numbers.jl`, `forwarddiff.jl` | core, merged | derivative-carrying numbers (§5) |
| `tableau.jl`, `dop853.jl`, `data/dop853.txt` | **removed** | home-rolled DOP853; no run path uses it (§4) |
| `startmap.jl` | escape study for now | shape disk → triangle at rest; may become core initial conditions (§8) |
| `names.jl`, `escape.jl`, `stretch.jl`, `labels.jl`, `verdict.jl`, `runner.jl`, `refine.jl` | escape study | lattice names, escape detection, verdicts, the runner, subdivision |

## 3. Interfaces

Three, already present in the code and kept:

**Equations.** A right-hand side `eq(dy, y)`, autonomous, in a known type (`PlainEquations` for the
Cartesian equations, `ChartEquations` for a Levi-Civita chart), so an integrator can recognise it.

**Charts** (`regularization.jl`). A regularization says which chart a state belongs in and provides each
chart's equations and conversions:

```
plain_chart(reg)                            the chart named "plain" (Cartesian, time as variable)
select(reg, y, current)                     the chart the Cartesian state y should be in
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
3. **One set of equations.** If a method needs the equations in another form (the Taylor library's fast
   path, `@taylorize`, needs them in a restricted form), that form is tested equal to `cartesian.jl` and `levicivita.jl` in every
   number type.
4. **Every method tested** against the independent truths of R6, in every precision it serves.

The methods:

| Precision | Method | Role |
|---|---|---|
| double | **Vern9** (OrdinaryDiffEq, through `integrators/common.jl`) | the main configuration (R1) |
| double-double and above | **Taylor** (TaylorIntegration's `TaylorMethod`, with changes T1–T3) | the main method at high precision (R2, R3): its order grows with the digits, ~30 at 1e-28 and ~70 at 1e-60, where a fixed-order method's step count blows up |
| double-double | **Feagin12** (OrdinaryDiffEq, same adapter) | independent cross-check of Taylor; within ~1.5× of it in the 2026-11-23 pilot |

**Removed:** the home-rolled DOP853 (`dop853.jl`, `tableau.jl`, `data/dop853.txt`, its coefficient
test). It ties the library's in double, is ~5× slower than Taylor in double-double, and no run path
uses it. It stays in history.

### Taylor: the library, with three documented changes

**Why Taylor needs changes when Vern9 does not.** Vern9 checks its work after every step: it compares
two answers of different order, and redoes the step if they disagree by more than the tolerance (with
ForwardDiff numbers, the derivative parts count in that comparison). Taylor decides *before* it steps:
it builds the Taylor series of the solution at the current point, picks the step length at which the
series' last coefficients say it is still accurate, takes the step, and never checks afterwards. So
everything depends on the step length being chosen from the right series. All three changes are
about that, or about landing exactly at the end.

Measured on 2026-12-01 with TaylorIntegration 0.18.20 and OrdinaryDiffEqCore, driven one step at a
time (`init` + `step!`), as the run loop does. Probes: a two-body Kepler orbit, against a 256-bit
reference.

| Change | Without it (measured) | What the change does |
|---|---|---|
| **T1. First step of a leg** | Stepping one step at a time, the first step length comes from the solver library's generic guess, not from the Taylor series. Taylor never rejects a step, so a bad guess goes through silently. On an orbit of eccentricity 0.999 started at its closest point, the guess was 4.5e-5 where the series gives 6.0e-6, and the state after that step was wrong by about 5,000 times its size. The library's own `solve` does this right, but it cannot be stepped one step at a time. | Sets the first step from the series, by the library's own rule (`stepsize`), as its `solve` does. |
| **T2. Landing on the end time in double-double** | The library makes `t + step` exactly representable with a check (TwoSum) that assumes correctly rounded addition. Double-double addition is not correctly rounded, so the check can fail every time and the library stops with an error: on 5.5% of 10⁶ random double-double inputs, and in a real run landing at 2π. | For `Double64` only: the step is cut so as not to pass the end time, without the exactness check. |
| **T3. Derivatives in the step rule** | With ForwardDiff numbers, the step rule measures each coefficient by its value only. The derivative's series can converge more slowly, and nothing notices. Circular orbit, one period: derivative error 2.6e-5 at tolerance 1e-12 (2.4e-10 at 1e-16), while the state is accurate to the tolerance. | A dual's size for the step rule counts its derivative parts, as DiffEq's error measure does for Vern9. Measured: derivative error 3.1e-13 at 1e-12 (4.8e-14 at 1e-16). This matches Vern9 (3.0e-13) and the library's own derivative carrier, jet transport (3.6e-13). Cost: 13 steps instead of 4. |

Each change lives in one short, commented place in `integrators/taylor.jl`, has a test that fails
without it (the cases above), and is reported upstream; when the library fixes one, the change and
its test are removed together.

Not needed any more: the old fix for the step length with derivatives. OrdinaryDiffEqCore now drops
the derivative part of the step length itself (`SciMLBase.value`), so stepping with ForwardDiff works
unpatched.

**The fast path.** The library's `@taylorize` fast path needs the equations rewritten in a restricted
form. On Kepler it gave the same results to the last digit and was 1.4× faster in double, 4.7× in
double-double and 5× at 64 digits. If it is used, the rewritten equations fall under rule 3: they are
tested equal to `cartesian.jl` and `levicivita.jl` in every number type. Today's copies have no such
test.

**Past results.** Today's `taylor.jl` has T1 and T2 but measures duals by value only (no T3). Any
double-double derivatives computed with it may carry derivative error well above the tolerance. Which
runs used them is not yet checked.

Our own Taylor integrator (a version worked at 64 digits on 2026-11-20, `slop/julia/bench.jl`) is a
later experiment, in `slop/`, not part of the core.

## 5. Numbers and derivatives

- Number types: `Float64`; `Double64` (DoubleFloats) for double-double; a 48–64-digit type for R3
  (the 2026-11-20 work used `Float64x4` from MultiFloats; to be chosen).
- **One derivative type: ForwardDiff duals**, which the library integrators accept. Today the start map
  uses a second, home-made `Dual` (`numbers.jl`) and converts with `carried()`.
- *To check before deciding:* the home-made `Dual` computes values bit-identically to plain arithmetic
  (its tests check this). Whether ForwardDiff gives the same, and whether anything depends on it (e.g.
  identical steps with and without derivatives), is measured first; if it matters, the question comes
  back.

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
  Project.toml          package Choreographies (the core)
  src/                  equations, charts, run loop, integrators, numbers
  test/                 fast/ (every change), slow/ (end of each step)
  studies/escape/       package EscapeStudy, depending on the core by path
    Project.toml  src/  test/
```

Julia itself then enforces the arrow: the core cannot load a study.

```bash
juliaup add 1.13 && juliaup default 1.13                 # once
julia --project=compute -e 'using Pkg; Pkg.instantiate()'
npm run test:julia                                         # fast tests (part of npm run check)
julia --project=compute compute/test/runtests.jl slow    # slow tests: the full integrator matrix
```

**Cross-language tests.** TypeScript (`src/`, DOP853) integrates a few initial conditions and saves the
states as a fixture; the Julia core reproduces them to a stated tolerance. They compare *solutions*, so
they check the mathematics, not one copy of an algorithm against another.

## 8. Open questions

1. **Taylor beyond Kepler.** Answered on Kepler (§4): the library needs three changes, T1–T3.
   Not yet tested: the three-body and Levi-Civita equations; double-double and 64 digits with
   derivatives; the fast path with derivatives. Also: which past runs used double-double derivatives
   from today's `taylor.jl` (§4, past results).
2. **The 48–64-digit number type** (§5).
3. **ForwardDiff values bit-identical to plain arithmetic?** (§5).
4. **Does the start map belong in the core** as initial conditions (as `src/ics/` does for TypeScript),
   or with the study? Decided in the reading pass.
5. **Package names.** Default: `Choreographies` (core), `EscapeStudy`.
