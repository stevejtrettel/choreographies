# Regularization as pulling the ODE back: from Levi-Civita to Moeckel–Montgomery

Status: **explainer, in progress** (2026-10-31). Sections 1–7 are written:
the idea, two warm-ups, Lemaître's map, the momenta, and the regularized
Hamiltonian. §6–7 are implemented as `LemaitreThreeBody`
(`src/regularize/lemaitre.ts`). §8–9 are outlined: triple collision, and what
this means for the code. Every formula marked
**[checked]** was verified numerically or against our code. All derivations
in §1–5 were re-checked step by step on 2026-10-31, which corrected two claims
in §1.

Conventions (Montgomery's, as everywhere in this repo):
- U = Σ m_i m_j / r_ij > 0, the energy is H = K − U, and G = 1.
- Planar vectors are complex numbers.
- For complex a, b, the real dot product is Re(ā b).

---

## 1. The idea

Near a collision, Newton's equations are a vector field X_H on phase space
that blows up. There is no smooth way to continue a solution through the
collision in the original coordinates.

Regularization finds:
- **another space** N;
- **a map** Φ: N → (phase space) that is singular exactly over the collisions;
- **a positive function** g that vanishes there.

These are chosen so that the **pulled-back, time-rescaled** vector field on N
is smooth everywhere, collisions included. Solutions of the smooth field on N
map under Φ to solutions of Newton's equations, traced at a different speed
(dt = g ds). Away from collisions this is just a change of variables.
*At* a collision, the smooth field on N supplies the continuation that the
original coordinates couldn't.

The recipe has four ingredients. Each one turns out to be necessary.

1. **A branched cover of configuration space.** Take Φ: N → M (the
   configuration space) to be a covering map away from the collision set C,
   branched over C, and locally a squaring map there. The square root is what
   makes a velocity that becomes infinite at collision correspond to a finite
   velocity upstairs. §3 shows exactly how.
2. **Lift the momenta canonically.** The cotangent lift of Φ is a symplectic
   map. So Hamilton's equations for H pull back to Hamilton's equations for
   H ∘ Φ. No new dynamics is introduced; only the coordinates change.
3. **Change time on a fixed energy level (Poincaré's trick).** H ∘ Φ is still
   singular on Φ⁻¹(C). Multiply by g and fix the energy h:

       K = g · (H ∘ Φ − h).

   Then X_K = g X_{H∘Φ} + (H∘Φ − h) X_g. On the level set K = 0, i.e.
   H∘Φ = h, the second term vanishes. So X_K = g X_{H∘Φ}: the same orbits,
   traced with dt = g ds.
4. **Check smoothness.** The point of choosing Φ and g together is that
   K turns out to be smooth (polynomial or rational) across Φ⁻¹(C).

Why both 1 and 3 are needed:
- **A time change alone isn't enough, while q stays a coordinate.** Near a
  planar collision, the acceleration μ/r² dominates the velocity, so the
  vector field (q̇, v̇) = (v, −μq/r³) points along (0, −q̂), where q̂ = q/|q| is
  the direction of approach. Multiplying by g > 0 doesn't change that
  direction. With Sundman's g = r and velocity variable q′ = r q̇, on the
  energy level |q′|² ≈ 2μr, the field tends to (0, 2μ cos θ · q̂′ − μ q̂), with
  θ the angle between q and q′. Along a radial approach that is (0, μq̂).
  Either way the limit at the collision depends on the direction of approach,
  so the field has no continuous extension there. The only
  way out is to make the rescaled field *vanish* at the collision, and then the
  collision becomes a rest point that is reached only at infinite fictitious
  time. That is exactly the stall we measured with Antoñana's renormalization
  (`regularization.md` §2): his factor behaves like r^{3/2}, so a head-on
  collision sits at τ = ∞. (In 1D, q̂ is constant along the line, and
  Sundman alone does work: r″ = μ + 2hr.)
- **The cover alone isn't enough.** H ∘ Φ is still singular; the singularity
  just moves upstairs.
- **The energy is fixed, but not for smoothness.** K = g·(H∘Φ − h) is smooth
  everywhere in the examples below. What needs H∘Φ = h is the *equivalence*:
  X_K = g X_{H∘Φ} holds only on the level set. Off it, g X_{H∘Φ} is still
  singular, and K's flow is not a reparametrized Newtonian flow. So h is a
  parameter that must be set to the orbit's energy.

---

## 2. Warm-up: radial Kepler

Take Kepler on a line: H = p²/2 − μ/r, with r > 0. At a collision, r → 0 and
|p| ~ (2μ/r)^{1/2} → ∞.

**The cover:** r = u², a 2:1 map from ℝ to ℝ_{≥0}, branched at 0.

**The canonical lift:** p dr = p · 2u du, so the new momentum is P = 2u p, and
p = P/(2u).

**The pulled-back Hamiltonian:**

    H ∘ Φ = P² / (8u²) − μ / u².

Both terms are singular in the same way, like u⁻². The reason: the lift
divides the momentum by 2u = 2√r, and that puts a 1/r into the kinetic term
matching the 1/r of the potential. So a single factor g = u² = r cures both:

    K = u² (H∘Φ − h) = P²/8 − μ − h u²      (a polynomial).

Hamilton's equations in s:

    u′ = ∂K/∂P = P/4,  P′ = −∂K/∂u = 2h u,  so  u″ = (h/2) u,  t′ = u².

This is a harmonic oscillator for h < 0. At a collision u passes through 0
with finite speed, and r = u² comes back up: an elastic bounce. The momentum
upstairs stays finite: P = 2up ~ 2u·(2μ)^{1/2}/u = 2(2μ)^{1/2}. That is the
mechanism in one line.

---

## 3. Planar Kepler: Levi-Civita

This is exactly what `RegularizedKepler` in `src/regularize/levi-civita.ts`
integrates.

**The cover:** q = z², with z, q ∈ ℂ. This is 2:1 away from 0, branched at
the collision q = 0. Its deck group is z ↦ −z.

**The canonical lift:** the real 1-form Re(p̄ dq) has to equal Re(w̄ dz).
Since dq = 2z dz, this gives w̄ = 2z p̄, so

    w = 2 z̄ p,   p = w / (2 z̄).                                   [checked]

**The pulled-back Hamiltonian:** |p|² = |w|²/(4|z|²) and |q| = |z|², so

    H ∘ Φ = |w|² / (8|z|²) − μ / |z|².

As in §2, both terms behave like |z|⁻². Take g = |z|² = |q|:

    K = |z|² (H∘Φ − h) = |w|²/8 − μ − h|z|².                       [checked]

Hamilton's equations, with z = x + iy and w = (w_x, w_y) as canonical pairs:

    z′ = w/4,   w′ = 2h z,   so   z″ = (h/2) z,   t′ = |z|².

**Connection to the code:**
- K = 0 is |w|²/8 = μ + h|z|². With z′ = w/4, that's 2|z′|² − h|z|² = μ,
  exactly `RegularizedKepler.constraint`.
- z′ = w/4 = ½ z̄ p = ½ z̄ q̇ is the conversion in `toLeviCivita`.

**What the collision looks like:** z passes through 0 along a straight line,
and q = z² bounces. Through z = 0 the orbit moves from one sheet of the cover
(z) to the other (−z).

`LeviCivitaPair` does the same for one pair of three bodies, with g = r_ij. It
is singular when *another* pair collides, which is why switching was needed.

---

## 4. Three bodies: where the collisions live

**Configuration space.** Remove translations by working with relative
positions X_ij = q_i − q_j. These satisfy

    X₁₂ + X₂₃ + X₃₁ = 0,

so the translation-reduced configuration space is a 2-dimensional complex
space 𝒞 ≅ ℂ², for example with coordinates (X₁₂, X₃₁). The masses don't enter
here. They enter only through the kinetic energy, i.e. the metric (§6).

**Collisions.** The collision set is the union of three complex lines through
the origin, X₁₂ = 0, X₂₃ = 0 and X₃₁ = 0, and these meet only at 0, which is
triple collision.

**The shape sphere.** Rotation and scaling act on 𝒞 as multiplication by a
nonzero complex number λ = (scale)·e^{i·angle}. So shapes are complex lines
through 0 in 𝒞, the projective line

    shape sphere = ℙ(𝒞) ≅ ℂℙ¹ ≅ S².

The three collision lines are three *points* on it:
- [X₁₂ : X₃₁] = [0 : 1]: bodies 1 and 2 collide;
- [1 : 0]: bodies 3 and 1 collide;
- [1 : −1]: bodies 2 and 3 collide.

Montgomery's shape sphere uses mass-weighted coordinates, so its round metric
depends on the masses. As a complex projective line with three marked points,
it does not.

**What we want.** A map Φ: 𝒩 → 𝒞 that is branched over all three lines at
once, and looks like a squaring map near each line, the way q = z² looks near
q = 0. Then, as in §3, every binary collision should become a regular point.

---

## 5. Lemaître's map

**First attempt: a square root per pair.** Put z_ij² = X_ij for each pair.
Then the three z's are not independent, because the X's sum to zero:

    z₁₂² + z₂₃² + z₃₁² = 0.

This is a quadric cone in ℂ³: smooth except at its vertex z = 0 (triple
collision), and 2-dimensional, as it should be.

**Lemaître's parametrization of the cone.** A conic has a rational
parametrization, like the circle's. Lemaître's uses two complex numbers
x = (x₁, x₂):

    z₁₂ = 2i x₁x₂,   z₃₁ = x₁² + x₂²,   z₂₃ = i (x₁² − x₂²).

Check:

    z₁₂² + z₃₁² + z₂₃² = −4x₁²x₂² + (x₁² + x₂²)² − (x₁² − x₂²)² = 0.   [checked]

So the regularized configuration is x ∈ ℂ², four real numbers, the same count
as the reduced configuration itself. The map down is

    Φ(x) = (X₁₂, X₃₁, X₂₃) = (z₁₂², z₃₁², z₂₃²)
         = (−4x₁²x₂²,  (x₁² + x₂²)²,  −(x₁² − x₂²)²),

which is homogeneous of degree 4 in x. Since the X's sum to zero, write it as
a map to 𝒞 = ℂ² with coordinates (X₁₂, X₃₁).

**The branching is exactly at the collisions.** The complex Jacobian of
x ↦ (X₁₂, X₃₁) is

    det DΦ = 32 x₁x₂ (x₁² + x₂²)(x₁² − x₂²) = −16 z₁₂ z₃₁ z₂₃.          [checked]

So Φ is a local diffeomorphism everywhere except where some z_ij = 0, that is,
over the binary collisions (and at x = 0, over triple collision).

**Near a binary collision, Φ is a squaring map.** Take a point where z₁₂ = 0
but z₃₁, z₂₃ ≠ 0. The map x ↦ (z₁₂, z₃₁) has Jacobian

    det [[2i x₂, 2i x₁], [2x₁, 2x₂]] = −4i (x₁² − x₂²) = −4 z₂₃ ≠ 0,       [checked by hand]

so (z₁₂, z₃₁) are local coordinates upstairs. In them, Φ is
(z₁₂, z₃₁) ↦ (X₁₂, X₃₁) = (z₁₂², z₃₁²): squaring in the colliding pair's
coordinate, and a local diffeomorphism (z₃₁ ≠ 0) in the other. The same holds
at the other two collisions, using the other pairs.

**On the shape sphere: a degree-4 map, branched at an octahedron.** Because Φ
is homogeneous, it descends to a map of projective lines,

    [x₁ : x₂] ↦ [X₁₂ : X₃₁] = [−4x₁²x₂² : (x₁² + x₂²)²],

of degree 4. Write ζ = x₁/x₂ for the coordinate on the upper sphere. The
preimages of the three collision points are:

| collision | condition | ζ |
|---|---|---|
| 1–2 (X₁₂ = 0) | x₁x₂ = 0 | 0, ∞ |
| 3–1 (X₃₁ = 0) | x₁² + x₂² = 0 | ±i |
| 2–3 (X₂₃ = 0) | x₁² − x₂² = 0 | ±1 |

[checked]

- Each collision point has two preimages, each a double (squaring) point, and
  2 × 2 = 4 = degree.
- The six points 0, ∞, ±1, ±i are the vertices of an octahedron inscribed in
  the Riemann sphere. This is Moeckel–Montgomery's "octahedral covering".
- Riemann–Hurwitz agrees. For a degree-d map of spheres,
  2 = 2d − Σ(e_p − 1). With d = 4, the total ramification is Σ(e_p − 1) = 6,
  which is exactly six points of index 2. So these six are the only branch
  points.
- **It is a Galois cover.** On the sphere, ζ ↦ −ζ and ζ ↦ 1/ζ leave the map
  unchanged: both terms are invariant under x₂ ↦ −x₂ and under swapping x₁ and
  x₂. So the deck group is the Klein four-group {ζ, −ζ, 1/ζ, −1/ζ}, of order
  4 = degree.

**In ℂ² it is 16-to-1.** Away from the collisions, every configuration has
exactly 16 preimages x. There are at most 16 by Bézout: two equations of
degree 4, with no solutions at infinity, because X₁₂ and X₃₁ have no common
zero except x = 0. And 16 are given by the group of 16 maps

    (x₁, x₂) ↦ (a x_σ(1), b x_σ(2)),   a ∈ {±1, ±i},  b = ±a,  σ ∈ S₂.  [checked]

The factor 16 is 4 × 4:
- 4 is the degree on the sphere;
- 4 more is the fourth roots of unity: x ↦ λx multiplies X by λ⁴.

They are all equally good lifts, just as ±z are for Kepler. Passing through a
binary collision moves an orbit from one lift to another.

**Summary so far.** Configurations upstairs, x ∈ ℂ², map 16:1 onto
configurations downstairs. The map is branched exactly over the binary
collisions, and near each it is a squaring map, so each pair's relative
vector is an exact square: X_ij = z_ij(x)². This is the configuration half
of the recipe in §1. The other half is the momenta and the time change.

---

## 6. Momenta: the cotangent lift

Implemented in `src/regularize/lemaitre.ts` (`LemaitreThreeBody`). Every step
below is checked by `test/lemaitre.test.ts` [checked].

**Downstairs.** Use the coordinates A = X₁₂ and B = X₃₁ on 𝒞, and put the
center of mass at 0. Then

    q₁ = (m₂A − m₃B)/M,   q₂ = q₁ − A,   q₃ = q₁ + B.

The kinetic energy is ½ Ẋᵀ G Ẋ, with a real 2×2 mass metric G. It acts on the
x and y parts of the complex vector Ẋ = (Ȧ, Ḃ) alike. The momenta are P = G Ẋ,
and

    H = ½ P* G⁻¹ P − U,   U = m₁m₂/|A| + m₃m₁/|B| + m₂m₃/|A + B|.

**The lift.** The real 1-form Re(P* dX) must equal Re(ξ* dx). Since
dX = DΦ dx, this gives ξ = (DΦ)* P. With

    DΦ = [[4i z₁₂ x₂, 4i z₁₂ x₁], [4 z₃₁ x₁, 4 z₃₁ x₂]],   det DΦ = −16 z₁₂ z₃₁ z₂₃,

invert by the adjugate N: P = N* ξ / conj(det DΦ). The two components of N* ξ
factor nicely:

    N* ξ = (4 z̄₃₁ c,  4i z̄₁₂ d),   c = x̄₂ξ₁ − x̄₁ξ₂,   d = x̄₁ξ₁ − x̄₂ξ₂.

Write G⁻¹ = [[a, b], [b, e]]. Then, using |det DΦ|² = 256 r₁₂ r₃₁ r₂₃,

    kinetic energy = (a r₃₁ |c|² + 2b Re W + e r₁₂ |d|²) / (32 r₁₂ r₃₁ r₂₃),
    W = i z₃₁ z̄₁₂ c̄ d.

This is the three-body version of §3's |w|²/(8|z|²). The kinetic energy blows
up like 1/r_ij at each binary collision, and the potential m_i m_j / r_ij does
too, at the same rate.

## 7. The time change τ, and the regularized Hamiltonian

**A useful identity.** The total distance is a power of ‖x‖:

    S = r₁₂ + r₃₁ + r₂₃ = 4|x₁x₂|² + |x₁² + x₂²|² + |x₁² − x₂²|² = 2‖x‖⁴,   [checked]

using the parallelogram law on the last two terms. So the denominator of
Moeckel–Montgomery's

    τ = r₁₂ r₂₃ r₃₁ / S³

is S³ = 8‖x‖¹². It vanishes only at x = 0, triple collision. And τ ≤ 1/27 by
AM–GM, with equality exactly when r₁₂ = r₂₃ = r₃₁: the equilateral triangle.

**The cancellation.** Multiply H − h by τ. The product Π = r₁₂ r₂₃ r₃₁ in τ's
numerator cancels the kinetic energy's denominator and each 1/r_ij in U. What
is left is a polynomial over S³:

    K = τ (H − h) = (T̃ − Ũ − hΠ) / S³,
    T̃ = (a r₃₁ |c|² + 2b Re W + e r₁₂ |d|²) / 32,
    Ũ = m₁m₂ r₃₁ r₂₃ + m₃m₁ r₁₂ r₂₃ + m₂m₃ r₁₂ r₃₁.

Here r_ij = |z_ij|², which is quartic in x.

**The tests check** that this K equals τ(H − h) computed the singular way:
convert to Cartesian and take the ordinary energy. They agree to 1e-13 at four
energies [checked].

**Hamilton's equations.** The canonical pairs are (Re x_k, Re ξ_k) and
(Im x_k, Im ξ_k). With Wirtinger derivatives, for real K
(∂K/∂Re + i ∂K/∂Im = 2 ∂K/∂conj):

    x′ = 2 ∂K/∂ξ̄,   ξ′ = −2 ∂K/∂x̄,   t′ = τ.

The derivatives of T̃, Ũ and Π are written out term by term in the code. The
tests check them against finite differences of K [checked].

**What this buys, measured** at tolerance 1e-13 (test/lemaitre.test.ts and
2026-10-31 runs):

| case | result |
|---|---|
| figure-eight | agrees with plain DOP853 to 1e-10 at t ≈ 5 |
| isosceles head-on collision, each pair | passes through; the symmetry holds to 1e-11, the energy to 1e-10 |
| exact head-on, vs the switching Levi-Civita integrator | agrees to 9e-14 just after the collision, 4e-12 at t = 2; plain DOP853 stops at the collision |
| Pythagorean, vs the switcher | agrees to 1e-10 at t = 20; plain is off by 1e-8 there |
| Pythagorean, steps to t = 20 | 510 (Lemaître), 830 (switcher), 1754 (plain) |
| K along every run | below 1e-12 |

- **Energy near a collision.** The *Cartesian* energy computed from the
  regularized state loses digits there: 3e-10 at the Pythagorean closest
  approach, back to 2e-13 by t = 20. The Cartesian velocity is huge at that
  moment, so this is cancellation in the conversion, not an error in the run.
- **Cost.** One evaluation of the right-hand side costs about 5 µs, against
  0.15 µs for Cartesian N-body. With the fewer steps, that is roughly 10×
  plain DOP853 overall. The complex helpers allocate small tuples; that can be
  optimized if it matters.

## 8. What is left: triple collision (to write)

Plan:
- x = 0 is the vertex of the cone. τ doesn't help there, since it is
  scale-invariant. Triple collision cannot be regularized (attributed to
  Siegel and to McGehee 1974; the original statements are still to check).
- Moeckel–Montgomery separate the size r from the shape, and blow up r = 0
  (McGehee). This gives a complete flow on a 5-dimensional manifold with
  boundary, at fixed energy and angular momentum.
- For computing near-triple encounters, this means slowing time like r^{3/2}.

## 9. For the code (to discuss)

Plan:
- **The simplest global system:** the unreduced Lemaître–τ system on
  (x, ξ, t) ∈ ℝ⁹, with no rotation reduction and no blow-up. **Done:**
  `LemaitreThreeBody`, an `OdeSystem` with conversions to and from Cartesian.
- **The common interface, done** (`src/regularize/physical-time.ts`). A
  `RegularizedSystem` is a system in s with t in its state, a rate dt/ds, and
  maps to and from Cartesian. `LeviCivitaPair` and `LemaitreThreeBody` both
  implement it. `PhysicalTimeStepper` runs any of them as a `Stepper` in
  physical time: it lands on given times, interpolates and rewinds, and
  carries a moving center of mass. The switcher uses the same pieces for its
  Levi-Civita legs. Every driver and page can now use the global
  regularization like any other integrator.
- **An independent check:** run the same start in Richard's notebook.

---

## Sources

- G. Lemaître, *The three body problem*, NASA CR-110 (1964); the 1955 paper
  was not located.
- J. Waldvogel, *A new regularization of the planar problem of three bodies*,
  Celest. Mech. 6 (1972) 221–231, DOI 10.1007/BF01227784; and the
  zero-angular-momentum version, 1982 (citation not located).
- D. C. Heggie, *A global regularisation of the gravitational N-body
  problem*, Celest. Mech. 10 (1974) 217–241, DOI 10.1007/BF01227621.
- R. Moeckel, R. Montgomery, *Symmetric regularization, reduction and blow-up
  of the planar three-body problem*, Pacific J. Math. 262 (2013) 129–189,
  arXiv:1202.0972.
- D. Rose, H. Dullin, *A symplectic integrator for the symmetry reduced and
  regularised planar 3-body problem with vanishing angular momentum*,
  Celest. Mech. Dyn. Astron. 117 (2013) 169–185, arXiv:1302.0912.
- The survey `output/reports/Few body regularization methods.md` (not in git).

## To confirm with Richard

- The notebook's `Y12` y-component looks like a typo (`regularization.md` §4.1).
- Whether `Hquad` uses exactly this Lemaître parametrization and sign
  convention, z₁₂ = 2i x₁x₂.
- Whether the unreduced Lemaître–τ system (§9) is a sensible thing to
  integrate, or whether there is a reason to always reduce.
