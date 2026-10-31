# Build plan: DOP853 stepper and first driver

**Status: done (2026-10-30). Kept as a record.**
- Steps A–E are built and tested: `src/integrate/dop853.ts`, `test/dop853.test.ts`.
- Compensated summation went in with step B.
- Step F's `advanceTo` was replaced by two drivers: `sampleAt`
  (`src/integrate/sample.ts`) and `traceTo` (`src/integrate/trace.ts`).
- Step G's figure-eight closure is checked in `test/initial-conditions.test.ts`.
- Events are the next integrator work.

A concrete plan for writing the first integrator. Read with:
- [dop853.md](dop853.md): the algorithm, following Hairer exactly;
- [the interface decision](../decisions/2026-10-30-integrator-interface.md):
  `OdeSystem`, `Stepper`, drivers.

Goal: every piece is small, reviewable, and has a test that is written first.
Claude writes the code; Steve directs and decides.

---

## 1. Files

```
src/integrate/
  types.ts                  OdeSystem, Stepper, StepStatus, StepStats
  dop853-coefficients.ts    (generated, done)
  dop853.ts                 class Dop853 implements Stepper
  advance.ts                driver: advanceTo(stepper, tEnd, options)
  index.ts                  re-exports
test/
  helpers/rk-order-conditions.ts   (done)
  helpers/ode-problems.ts          test ODEs with exact solutions
  dop853-coefficients.test.ts      (done)
  dop853.test.ts                   stepper tests, grouped by build step
  advance.test.ts
```

Events come next, in `events.ts` (a driver). They are not part of this plan,
but `rewind()` and lazy dense output are built now so events can use them.

---

## 2. Types (`types.ts`): proposed exactly

```ts
/** A first-order system y′ = f(t, y). Knows nothing about integrators. */
export interface OdeSystem {
  readonly dimension: number;
  /** Error control uses y[0 .. errorDimension). Default: dimension. */
  readonly errorDimension?: number;
  /** Write f(t, y) into out. Must not keep references to y or out. */
  rhs(t: number, y: Float64Array, out: Float64Array): void;
}

export type StepStatus =
  | "ok"
  | "stepTooSmall"        // 0.1·|h| ≤ |t|·eps (Hairer's test)
  | "tooManyRejections"   // > maxRejections consecutive rejections
  | "reachedLimit";       // already at tLimit; nothing to do

export interface StepStats {
  evaluations: number;    // calls to rhs, all causes
  accepted: number;
  rejected: number;
  lastError: number;      // scaled error of the last attempt (≤ 1 if accepted)
}

export interface Stepper {
  readonly system: OdeSystem;
  readonly t: number;
  readonly y: Float64Array;     // current state; same buffer for the stepper's lifetime
  readonly tPrev: number;       // start of the last accepted step (= t after reset)
  readonly hNext: number;       // signed proposed next step
  readonly stats: Readonly<StepStats>;

  /** Start at (t0, y0). direction = +1 or −1. h0 omitted → Hairer's hinit. */
  reset(t0: number, y0: Float64Array, direction?: 1 | -1, h0?: number): void;
  /** Take one accepted step, never past tLimit (in the direction of motion). */
  step(tLimit?: number): StepStatus;
  /** State at time t ∈ [tPrev, t] (either order if backwards). Writes into out. */
  interpolate(t: number, out: Float64Array): void;
  /** Return to the start of the last accepted step. Once per step. */
  rewind(): void;
}
```

`Dop853Options`:

| Option | Default | Note |
|---|---|---|
| `rtol` | **required** | no hidden defaults for accuracy |
| `atol` | **required** | number or `Float64Array` of length `errorDimension` |
| `hmax` | `Infinity` | |
| `safety` | 0.9 | Hairer `safe` |
| `minFactor` | 0.333 | Hairer `fac1`: `hnew/h ≥ minFactor` |
| `maxFactor` | 6 | Hairer `fac2`: `hnew/h ≤ maxFactor` |
| `beta` | 0 | Lund stabilization |
| `compensated` | `true` | Kahan summation on `y ← y + Δ` |
| `maxRejections` | 50 | consecutive, per `step()` call |
| `fixedStep` | `false` | if true: no error control, `h = h0` always (for convergence tests and debugging) |

Decisions in here worth a second look:
- **Tolerances are required.** A research tool shouldn't silently pick an
  accuracy.
- **`fixedStep` mode.** This lets us test order 8 directly, and it's handy for
  debugging.
- **Non-finite errors are rejections.** If `rhs` produces NaN/Inf (e.g. at a
  collision), `err` is NaN. Hairer's code would then propagate NaN into `h`.
  We treat a non-finite `err` as a rejection with maximal shrink
  (`h ← minFactor·h`). After `maxRejections` rejections, return
  `tooManyRejections`. The state is never NaN after a failed step.
- **`y` is a stable buffer.** We copy into it on acceptance rather than swapping
  buffers, so a caller holding `stepper.y` never sees a stale buffer. The copy
  costs `n` operations against 12 `rhs` calls.
- **`direction` is set at `reset`,** not inferred from a target, because live
  use has no target.

---

## 3. Inside `Dop853`

### Buffers (all `Float64Array(n)`, allocated in the constructor)

| Buffer | Holds |
|---|---|
| `k[0..15]` | stages 1..16 of the current step (`k[12]` = f at the new point) |
| `stage` | scratch for stage arguments `y + hΣ a k` |
| `yNew` | candidate new state |
| `y` | current state (public, stable) |
| `yPrev` | state at `tPrev` (for interpolation and rewind) |
| `carry`, `carryPrev` | Kahan compensation, current and at `tPrev` |
| `r[0..7]` | dense-output coefficients of the last step |

Scalars to track:
- **time:** `t`, `tPrev`, `hNext`, `direction`
- **step-control memory:** `facOld`, `rejectedLast`
- **for rewind:** `hNextPrev`, `facOldPrev`, `rejectedLastPrev`
- **flags:** `fsalPending`, `denseValid`, `canRewind`

**FSAL without copying:**
- After an accepted step, `k[12]` holds `f(t, y)`. Set `fsalPending = true`.
- At the start of the next `step()`, swap the references `k[0] ↔ k[12]`.
- Until then, `k[0..12]` still describe the last step, which is exactly what
  lazy dense output and `rewind()` need.

### `reset(t0, y0, direction = 1, h0?)`

1. Copy `y0` into `y` and `yPrev`. Zero both carries.
2. Set `t = tPrev = t0`. Evaluate `k[0] = f(t0, y0)`.
3. `hNext = h0 ?? hinit()`, following [dop853.md §3](dop853.md); clamp to `hmax`
   and apply the sign of `direction`.
4. `facOld = 1e-4`, `rejectedLast = false`.
5. `fsalPending = false`, `denseValid = false`, `canRewind = false`.

### `step(tLimit?)`

```
if fsalPending: swap k[0], k[12]; fsalPending = false
if tLimit given and (tLimit − t)·dir ≤ 0: return "reachedLimit"
h = hNext; rejections = 0
loop:
  if 0.1·|h| ≤ |t|·EPS: return "stepTooSmall"     (state unchanged)
  last = tLimit given and (t + 1.01·h − tLimit)·dir > 0
  if last: h = tLimit − t
  stages 2..12 into k[1..11]                        (11 evaluations)
  Δ_i = h·Σ b_J k_J,i;  yNew_i = y_i + Δ_i  (compensated: see below)
  err = Hairer's estimate over i < errorDimension (dop853.md §2.4)
  if fixedStep: err = 0
  if err is not finite: fac11 = ∞ → treat as reject with h ← minFactor·h
  compute fac11, hnew (dop853.md §2.5)
  if err ≤ 1:                                       ACCEPT
    save for rewind: copy y→yPrev, carry→carryPrev; tPrev = t;
                     hNextPrev = hNext; facOldPrev = facOld; rejectedLastPrev = rejectedLast
    k[12] = f(t + h, yNew)                          (1 evaluation)
    copy yNew → y; carry ← carryNew; t = last ? tLimit : t + h
    facOld = max(err, 1e-4)
    hnew = clamp |hnew| ≤ hmax; if rejectedLast: |hnew| ≤ |h|
    hNext = fixedStep ? h : hnew;  rejectedLast = false
    fsalPending = true; denseValid = false; canRewind = true
    return "ok"
  else:                                             REJECT
    h = h / min(1/minFactor, fac11/safety); rejectedLast = true
    if ++rejections > maxRejections: return "tooManyRejections"
```

Notes:
- `t = last ? tLimit : t + h` lands exactly on `tLimit`, with no round-off in time.
- **Compensated update** (Kahan), per component:
  `δ = Δ_i + carry_i;  yNew_i = y_i + δ;  carryNew_i = δ − (yNew_i − y_i)`.
  With `compensated: false`: `yNew_i = y_i + Δ_i`, carry stays 0. This
  should match Hairer's arithmetic exactly.
- The error-scale `sk_i` uses `max(|y_i|, |yNew_i|)`, as in Hairer.

### `interpolate(t*, out)`

- **Range check:** `t*` must lie in `[tPrev, t]`, up to a few ulps; otherwise
  throw (that's a caller bug).
- **Exact endpoints:** if `t* === t`, copy `y`; if `t* === tPrev`, copy `yPrev`.
  Endpoints are exact bitwise.
- **Lazy dense output:** if `!denseValid`, compute stages 14–16 into `k[13..15]`
  (3 evaluations; rows use `k[12]`) and `r[0..7]` per [dop853.md §4](dop853.md),
  with `r1 = y − yPrev` (the actual difference). Set `denseValid = true`.
- **Evaluate:** `θ = (t* − tPrev)/(t − tPrev)` and use the nested formula.
- **FSAL buffers:** if `fsalPending` is false (just after `reset` or `rewind`),
  there is no step to interpolate; only `t* === t` is allowed.

### `rewind()`

- Requires `canRewind`, otherwise throw.
- Restore `y ← yPrev`, `carry ← carryPrev`, `t ← tPrev`, `hNext ← hNextPrev`,
  `facOld`, `rejectedLast`.
- `k[0]` still holds `f(tPrev, yPrev)`, so set `fsalPending = false`.
- `denseValid = false`, `canRewind = false`.
- **Stats are not undone.** The discarded work really happened.

---

## 4. Driver (`advance.ts`)

```ts
export type AdvanceStatus = "reached" | StepStatus | "tooManySteps";

/** Step until t = tEnd exactly (uses tLimit). Calls onStep after each accepted step. */
export function advanceTo(
  stepper: Stepper,
  tEnd: number,
  options?: { maxSteps?: number; onStep?: (s: Stepper) => void },
): AdvanceStatus;
```

Live animation doesn't use `advanceTo`. It calls `step()` until
`t ≥ tFrame` and then `interpolate(tFrame)`, which a tiny
helper can do later.

---

## 5. Test problems (`test/helpers/ode-problems.ts`)

Each problem has `system`, `y0`, `exact(t, out)` where known, and notes.

| Problem | Why |
|---|---|
| **Exponential**: `y′ = λy` | simplest check; exact |
| **Explicit time**: `y′ = cos(t)·y`, exact `exp(sin t)` | the only test that catches wrong `c_S` (autonomous problems never use them) |
| **Harmonic oscillator**: `x″ = −x` | exact; its local flow is a rotation, which gives the exact local solution for dense-output tests |
| **Kepler**, e = 0.5 and e = 0.9 | exact via Kepler's equation (Newton solve); tests adaptivity near pericentre |
| **Arenstorf orbit**: `μ = 0.012277471`, `y0 = (0.994, 0, 0, −2.00158510637908252240537862224)`, `T = 17.0652165601579625588917206249` | Hairer's classic DOP853 demo. Values checked: they close to ~1e-9 with 4·10⁶ RK4 steps. The orbit starts and ends close to the Moon (distance ~6e-3), which makes step-size control work. |
| **Figure-eight** (Rotating Eights IC, T = 2π) | our physics; closes to ~2e-13 (see literature.md §5) |
| **Blow-up**: `y′ = y²`, `y(0) = 1` (singular at t = 1) | failure path: must end with `stepTooSmall` or `tooManyRejections`, never NaN state |

---

## 6. Build order: small steps, each with tests that pass at the end

Tests are written first; each block in `dop853.test.ts` matches a step.

**Step A: types + test problems** (Claude). *Done
2026-10-30.*
- `types.ts`, `ode-problems.ts`, with self-tests that the exact solutions
  satisfy their ODEs (finite differences).
- A stub `Dop853` so tests compile.
- The Step B tests are written in `test/dop853.test.ts` and marked `todo`.
  Their thresholds were calibrated against a throwaway fixed-step
  implementation.

**Step B: fixed-step DOP853** (Claude; Steve reviews). *Done 2026-10-30.* Constructor, buffers, `reset`
(with `h0` given), `step()` with `fixedStep: true`.
Tests:
- one step costs 12 evaluations; `reset` costs 1;
- **order 8**: harmonic oscillator and explicit-time problem; the observed
  order `log2(err(h)/err(h/2))` is in [7.5, 8.5] while errors stay above ~1e-12;
- backward integration (`direction = −1`) returns to the start to ~1e-13.

**Step C: error control** (Claude; Steve reviews). *Done 2026-10-30.* Hairer's error estimate, step-size
control, rejection, `hinit`, `tLimit` landing.
Tests:
- Kepler e = 0.9 over 3 periods at `rtol = atol ∈ {1e-6, …, 1e-12}`:
  - the error decreases monotonically;
  - `error/tol` stays within [1e-3, 1e3];
  - accepted steps grow roughly like `tol^(−1/8)`.
- **Arenstorf:** closes after one period to < 1e-7 at `rtol = atol = 1e-12`.
- `step(tLimit)` lands exactly (`t === tLimit`).
- **Blow-up:** fails cleanly.

**Step D: dense output** (Claude; Steve reviews). *Done 2026-10-30.* Lazy stages 14–16, `r0..r7`, `interpolate`.
Tests:
- **local order**: harmonic oscillator, fixed steps; the max over θ of
  |interpolant − local exact flow from `yPrev`| scales like h⁸ (observed order
  of the local error in [7.5, 8.5]);
- endpoints exact bitwise; C¹ across step boundaries
  (derivative of the interpolant vs `f`, to ~tol);
- exactly 3 evaluations on the first `interpolate` in a step, 0 on later ones.

**Step E: compensated summation + rewind** (Claude; Steve reviews). *Done 2026-10-30.*
Tests:
- `rewind()` restores the state bitwise;
- re-stepping after `rewind()` with the same `tLimit` reproduces the step bitwise;
- `rewind()` twice throws;
- **compensation helps**: harmonic oscillator for 10⁵ periods at
  `rtol = 1e-14`; energy error with `compensated: true` is smaller than
  without. Make this a diagnostic script if it turns out too noisy for a test.

**Step F: `advanceTo` driver** (Claude; Steve reviews).
Tests:
- lands exactly at `tEnd`;
- `onStep` is called once per accepted step;
- `maxSteps` is honoured;
- failure statuses propagate.

**Step G: physics smoke test.** Figure-eight closure < 1e-11 at
`rtol = 1e-13`, with a minimal test-only planar N-body `rhs` until `model`
exists.

**Optional Step H: Fortran cross-check.** With `compensated: false`,
evaluation counts and step counts should match Hairer's code exactly on
Arenstorf. This needs `gfortran`, which isn't installed (Homebrew `gcc`
provides it).

---

## 7. Open before Step B

1. Are you happy with the types in §2, especially required tolerances,
   `fixedStep`, the status names, and the stable `y` buffer?
2. Should we install `gfortran` for Step H? Bitwise agreement with Hairer is
   the strongest test we can have, but it's optional.
