# Target papers and what they need from the code

Papers Steve and Richard are interested in, read for what the toolkit
must be able to do. Exploratory; revise as goals sharpen.

---

## Moeckel, Montgomery, Venturelli, *From Brake to Syzygy* (2011)

arXiv:1109.1089. Planar three-body problem.

**Setting.** A *brake orbit* has all velocities zero at some instant. It
starts on the Hill boundary, at negative energy and zero angular momentum.
Every brake orbit except Lagrange's reaches a *syzygy* (a collinear
configuration; binary collisions count, triple collision does not). The
*syzygy map* sends a brake initial condition to its first syzygy.

- Domain: the upper hemisphere of the shape sphere. At fixed energy −h,
  a shape determines the brake configuration, with size `r = V(x,y)/h`.
- Range: the collinear configurations in the Hill region.

**Results and questions that are computational:**

- Pictures of the syzygy map. Fig. 5 shows the images of lines of
  latitude and longitude on the shape sphere. Numerically the image is not onto.
- *Stuttering* orbits (syzygy sequences with a repeated symbol like
  "11") are an open set.
- Periodic brake orbits: a brake orbit that hits the collinear set
  **orthogonally** reflects into a periodic orbit. Thm 2 gives an
  isosceles one that is orthogonal at its 2nd syzygy.
- Conjecture 1: `İ < 0` along every brake orbit segment from the brake
  instant to the 1st syzygy. The evidence is numerical.
- Jacobi–Maupertuis (fixed-energy) minimizers from a point to the Hill
  boundary are brake orbits.
- Classic stress test: the Pythagorean problem (masses 3, 4, 5 at rest on
  a 3-4-5 triangle). Close encounters, then escape.

**Coordinates used:** Jacobi coordinates `ξ = (ξ1, ξ2) ∈ C²` with mass
weights `μ1, μ2`; size `r = √I`; shape `[ξ] ∈ CP¹` (the shape sphere), via
the affine chart `w = ξ2/ξ1` or via stereographic projection to S². Reduced
equations (21) in `(r, x, y)`. McGehee blow-up (22) for triple collision.
Levi-Civita for binary collisions.

**Needs from the code:**

| Need | Module |
|---|---|
| Brake initial conditions from a shape point + energy | `ics` |
| Integrate until the first syzygy: **event detection** with accurate root location | `integrate` |
| Syzygy type (which body is in the middle) and syzygy sequences | `analysis` |
| Flow-induced map sampled over a grid on the shape sphere (live-visualizable) | `ics` + `integrate` |
| Shooting for "orthogonal at kth syzygy" (not just periodicity) | `refine` |
| `I(t)`, `İ(t)` along trajectories | `model` / `analysis` |
| Jacobi coordinates, shape sphere, size, in both directions | `coords` (new) |
| Passing through or near binary collisions | regularization (Levi-Civita) |
| Integrating the reduced / blown-up ODEs, not just Cartesian N-body | integrators generic over any vector field |

---

## Montgomery, *The negative energy N-body problem has finite diameter* (2024)

arXiv:2406.05563. General N, any dimension d.

**Setting.** At energy E, solutions are reparametrized geodesics of the
Jacobi–Maupertuis (JM) metric `ds² = 2(U − E)⟨dq, dq⟩` (with the mass inner
product) on the Hill region `{U ≥ −E}`. For E < 0 the metric degenerates on
the Hill boundary `{U = −E}`, so travel along the boundary is free and the
boundary collapses to a point. Theorem: the completed space has finite diameter.
Scaling normalizes to E = −1.

**Computational questions:**

- Conjecture 1: `sup_q d_E(∂M_E, q) = d_E(∂M_E, 0)`. The farthest point from the
  Hill boundary is total collision. Proven for N = 2. Locally true for N = 3.
  `d_E(∂M, 0)` is computable from minimal central configurations.
- Numerically: compute the distance-to-Hill-boundary function `d(q)` on
  configuration (or shape) space and check where it is maximized. Minimizing
  geodesics from the boundary are brake orbits, which connects this to the
  paper above.

**Needs from the code:**

| Need | Module |
|---|---|
| JM length of a path: `∫ √(2(U − E)) ‖q̇‖ dt` (mass norm) | `action` (a second functional) |
| Paths with **boundary conditions** (fixed endpoint, endpoint free on the Hill boundary), not only periodic loops | `loops` → `paths` |
| Minimizing JM length between a point and the boundary | `optimize` |
| Alternative: shoot brake orbits and record JM length along them | `ics` + `integrate` |
| Central configurations (at least for N = 3, 4) | `analysis` |
| General N; eventually d = 3 | `model` dimension-generic |

---

## Design consequences (shared)

1. **Integrators act on any ODE system**, not on the N-body model
   specifically. Cartesian N-body, reduced shape equations, blown-up
   equations, and variational equations are all just vector fields.
2. **Events are first-class.** Syzygy, collision proximity, brake instants
   (`K = 0`), `İ = 0`, and orthogonality all need accurate root location
   using dense output.
3. **Paths, not just loops.** Periodic loops are one boundary condition
   among several (fixed endpoints, free endpoint on a constraint set).
4. **Two action functionals:** Hamilton's action at fixed period, and JM
   length at fixed energy.
5. **Coordinates module:** Jacobi coordinates, size/shape, and the shape sphere
   (both chart and S² versions), plus maps both ways.
6. **Initial-condition spaces with real structure:** the first concrete example
   is brake orbits parametrized by the shape sphere at fixed energy.
