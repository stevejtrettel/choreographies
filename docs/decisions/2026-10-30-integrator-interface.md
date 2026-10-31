# Integrator interface: steppers and drivers

Date: 2026-10-30. Status: accepted. Revisit once the first stepper (DOP853)
and the first driver exist.

## Decision

Integration is split into two layers.

**1. `OdeSystem`: what gets integrated.** It knows nothing about integrators.

```ts
interface OdeSystem {
  readonly dimension: number;
  readonly errorDimension?: number;   // error control on y[0 .. errorDimension); default all
  rhs(t: number, y: Float64Array, out: Float64Array): void;
}
```

Cartesian N-body, reduced shape equations, McGehee/regularized systems, and
systems augmented with variational equations are all `OdeSystem`s.

**2. `Stepper`: one method, one accepted step at a time.** DOP853 now,
IAS15 and others later. A stepper is an object (see
[conventions](2026-10-30-conventions-and-objects.md)) that owns its state
and every buffer.

```ts
interface Stepper {
  readonly t: number;
  readonly y: Float64Array;           // current state; callers read, never write
  readonly tPrev: number;             // start of the last accepted step
  readonly hNext: number;             // proposed next step
  readonly stats: StepStats;          // evaluations, accepted, rejected, last error

  reset(t0: number, y0: Float64Array, h0?: number): void;
  step(tLimit?: number): StepStatus;  // one accepted step, never past tLimit
  interpolate(t: number, out: Float64Array): void;  // t in [tPrev, t]
  rewind(): void;                     // back to the start of the last step
}
```

**3. Drivers: loops on top of any `Stepper`.** These are plain functions,
not methods, so every stepper gets them for free:
- advance to a time,
- advance until an event,
- record a `Trajectory`,
- compute a flow map.

## Rules

1. **Ownership.** The stepper owns `t`, `y`, the FSAL stage, and all buffers.
   `step()` retries internally until one step is accepted. Loops live in
   drivers.
2. **Output times don't shorten steps.** For animation frames and sampling,
   drivers step past the target and `interpolate` back. A driver passes
   `tLimit` only when the state must land exactly on a time.
3. **Dense output is lazy.** For DOP853, the 3 extra stages are computed on
   the first `interpolate()` within a step. Steps no one looks at cost nothing
   extra.
4. **Compensated summation is internal.** `y` is always the best double. The
   carry is private. Dense output uses the actual `y_new − y`, so
   interpolating at the end of a step returns exactly `y_new`.
5. **Tolerances.** `rtol` is a scalar. `atol` is a scalar or a per-component
   array. Error control runs over the prefix `y[0 .. errorDimension)`.
   **Layout convention:** physical state first, then variational and
   auxiliary components (e.g. `t` in time-renormalized systems).
6. **`hmax` defaults to `Infinity`.** We often don't know `t_end` in live use,
   and `tLimit` covers the cases where we do.
7. **Failures are returned, not thrown.** `step()` returns a `StepStatus`
   (`ok`, `stepTooSmall`, `tooManySteps`, …), so a scan over many initial
   conditions can mark a bad one and continue. Drivers stop on any status
   other than `ok`. *Added 2026-10-31 with the fixed-step RK4 stepper:*
   `nonFinite`, for a step that overflows when the method cannot retry with a
   smaller step; the state is left unchanged.
8. **Events.** Each event says how to land:
   - **exact:** find the root `t*` on dense output, `rewind()`, then call
     `step(t*)` until `t = t*`. This is normally one step, because a step
     shorter than the one just accepted almost always passes error control.
     The event state then has the method's full order, and no special
     "forced step" is needed. Use for events whose state we keep, plot, or
     refine, such as syzygies.
   - **interpolated:** take the dense-output value. Cheaper, and accurate to
     dense-output order. Use for markers and diagnostics.

Root finding itself (sampling `g` inside a step, bracketing, Brent/Illinois)
is specified with the event driver. See
[literature.md](../plans/literature.md) §3.

## Why

- New methods only implement the small `Stepper` interface. Events,
  trajectories, and flow maps work for all of them.
- Live use, batch scans, and shooting need different loops over the same
  steps. Drivers keep those loops out of the methods.
- Lazy dense output and not shortening steps for output both keep live
  integration as cheap as possible.
- Exact landing matters when event states feed maps and refinement (e.g. the
  syzygy map); interpolated landing is enough elsewhere.
