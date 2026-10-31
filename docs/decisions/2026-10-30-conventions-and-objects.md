# Montgomery's conventions; mathematical objects are objects

Date: 2026-10-30. Status: accepted.

## Physical conventions

Follow the choreography literature (Chenciner–Montgomery and later papers):

- **Force function**, positive:
  `U(q) = Σ_{i<j} m_i m_j / r_ij^a`, with `a = 1` Newtonian and `G = 1`.
- **Kinetic energy:** `K = ½ Σ m_i |q̇_i|²`.
- **Lagrangian and action:** `L = K + U`, `A = ∫ (K + U) dt`.
- **Energy:** `H = K − U`.
- **Equations of motion:** `m_i q̈_i = ∂U/∂q_i`.
- **Moment of inertia:** `I = Σ m_i |q_i|²`.
- **Angular momentum (planar):** `J = Σ m_i (x_i ẏ_i − y_i ẋ_i)`.

These signs are used throughout. We never use the physics potential
`V = −U` in code.

**Names in code are descriptive.** The symbol from the papers goes in the
doc comment:

| Math | Method |
|---|---|
| `U` | `forceFunction(q)` |
| `∂U/∂q` | `forces(q, out)`; `∂U/∂q_i` is the force on body `i` |
| `U` and `∂U/∂q` in one pass | `forceFunctionAndForces(q, out)` |
| `q̈` | `accelerations(q, out)` |
| `K` | `kineticEnergy(v)` |
| `H` | `energy(q, v)` |
| `J` | `angularMomentum(q, v)` |
| `I` | `momentOfInertia(q)` |
| | `centerOfMass(q, out)`, `linearMomentum(v, out)` |

## Code style: objects

Mathematical things (a system, a loop space, an integrator, …) are
**objects built once** from their defining data, for example
`new NBodySystem({ masses, exponent })`. They:

- precompute what they can (e.g. `m_i m_j`),
- own their scratch buffers, so methods don't allocate,
- expose methods that write into caller-supplied output buffers
  (raw indexing, see [raw-indexing](2026-10-30-raw-indexing.md)).

Added 2026-10-31:

- **A system with equations of motion is itself an `OdeSystem`.** It
  `implements OdeSystem` (`dimension`, `rhs`) and goes straight to a stepper,
  e.g. `new Dop853(new NBodySystem({ masses }), …)`. There is no separate
  `odeSystem()` factory.
- **Things with no parameters are plain functions, not objects.** An
  example is a coordinate change like Levi-Civita's
  `toLeviCivita` / `fromLeviCivita`.
- **Objects are built with `new`.** There are no factory functions that only
  wrap a constructor (the old `nBodySystem(…)` is gone).
