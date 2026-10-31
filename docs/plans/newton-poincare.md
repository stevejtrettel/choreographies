# Refining periodic orbits: Newton's method on a Poincaré return map

Status: **explainer, no code yet.** The goal is to understand this method well
enough to decide how to build it. Sections 1–7 explain the method; section 8
lists the questions to settle before any code is written; section 9 lists
sources.

Notation:
- The state is y = (q, v) ∈ ℝ¹², planar three bodies.
- The flow is φ_t, the vector field is X(y) = (v, a(q)), and a = M⁻¹∇U with
  U = Σ m_i m_j / r_ij > 0.
- The energy is H = K − U and the angular momentum is J.

## 1. The problem

A published initial condition p with period T almost closes:
|φ_T(p) − p| is somewhere between 1e-12 and 1e-5.

That gap has two sources:
- the number of digits printed;
- the integrator and arithmetic the authors used.

On an unstable orbit, the gap also grows like e^{λT}, where λ is the largest
Lyapunov exponent along the orbit. So a better integrator alone can't close
it. We need to **move p** to a nearby point that really is periodic, to as
many digits as doubles allow.

## 2. Why it's called Newton, and what gets differentiated

Write closure as a root-finding problem:

    G(p, T) = φ_T(p) − p = 0.

Newton's method solves G = 0 by repeating one step: replace G by its
linearization at the current guess, then solve the linearization exactly. The
derivative of G is the derivative of the **time-T flow map with respect to the
initial state**:

    M = Dφ_T(p)            (the monodromy matrix, 12×12)
    G(p + δ, T + τ) ≈ G(p, T) + (M − I) δ + X(φ_T p) τ.

So the step solves

    (M − I) δ + X τ = −G

and updates p ← p + δ, T ← T + τ. Then it repeats.

Near a nondegenerate root, the error squares at each step: 1e-6 → 1e-12 →
roundoff. That **quadratic convergence** is the whole point of Newton's method.
So yes, we pretend G is linear and solve exactly. It works because pretending
again at each new point fixes the error left by the previous step.

**Getting M.** There are two ways.

- **Finite differences.** Perturb each coordinate of p by h ≈ √ε·scale and
  integrate again. This costs 12 extra integrations (fewer after reduction, see
  §5) and gives about 8 good digits of M.
  - Newton tolerates an inexact M: it still converges, but linearly, at a rate
    set by the error in M. The *residual* G is computed exactly, so the final
    accuracy is not limited by the error in M.
- **Variational equation.** Integrate the linearization alongside the orbit:

      d/dt Ψ = DX(φ_t p) Ψ,   Ψ(0) = I,   M = Ψ(T),
      DX = [[0, I], [A(q), 0]],   A = ∂a/∂q = M⁻¹ ∂²U/∂q².

  This adds 144 extra ODE components, and it needs the Hessian of U, which is
  a closed-form pairwise formula. It is accurate to the integrator's tolerance.
  It also gives the **Floquet multipliers** (the eigenvalues of M), which
  measure linear stability, at no extra cost.

## 3. Why naive Newton fails: symmetries make M − I singular

Every continuous symmetry and conserved quantity puts a multiplier equal to 1
into M. The system is Hamiltonian, so these multipliers come in Jordan pairs
(Meyer–Hall–Offin, ch. on Floquet theory). For the planar three-body problem:

| Symmetry / integral | Right eigenvector of M (eigenvalue 1) | Left eigenvector / partner |
|---|---|---|
| time shift ↔ energy H | X(p): sliding along the orbit stays periodic | ∇H: nearby orbits at other energies have other periods, giving a Jordan block |
| rotation ↔ angular momentum J | the rotation generator (Rq, Rv) | ∇J: a Jordan block as well |
| translation ↔ linear momentum | 4 directions | removed by working in the center-of-mass frame |

So after reducing to the center of mass, the 8×8 matrix M has **four trivial
multipliers equal to 1**. The remaining four are the dynamically meaningful
ones. They come in reciprocal pairs λ, 1/λ, and in complex-conjugate pairs if
complex, because M is symplectic.

**Consequence.** M − I has a kernel, so Newton's linear system is singular. At
best the solution is not unique: you can slide along the orbit, or rotate.

**A worse problem: relative periodic orbits.** Alex's Orbit returns *rotated*,
φ_T(p) = R(θ) p with θ ≈ −52.7°. So G = φ_T(p) − p has **no root at all** near
p. The right equation is

    R(−θ) φ_T(p) − p = 0,   with θ also unknown.

This is the common case. Many orbits in our data sources are relative
periodic (see `data-sources.md`).

## 4. The standard cures

These are the same idea in different forms: add equations or remove unknowns
until the linear system is square and nonsingular.

1. **Phase conditions with extra unknowns** (AUTO, Doedel).
   - Make T and θ unknowns.
   - For each kernel direction, add one equation that pins it, e.g.
     ⟨X(p₀), p − p₀⟩ = 0 to stop sliding along the orbit.
   - In Hamiltonian systems the energy degeneracy needs an extra "unfolding"
     parameter (Muñoz-Almaraz et al. 2003).
2. **Least squares / pseudoinverse (Gauss–Newton).** Keep the singular system
   and take the minimum-norm δ. This is simple but hides the geometry
   (Deuflhard 2011; Allgower–Georg).
3. **Poincaré return map.** Remove the time-shift direction by working on a
   transversal section. Remove rotation, energy and J by choosing coordinates on
   the reduced space. **This is what we chose** (§5).
4. **Symmetric shooting.** If the orbit has a reversing symmetry, integrate
   only half a period and require the endpoint to lie on the symmetry's fixed
   set (Devaney 1976).
   - Brake orbits: start at rest and require v = 0 again at T/2.
   - This halves the integration time, and the half-period's error growth
     is about the square root of the full period's.
5. **Multiple shooting.** Split the period into segments, each with its own
   unknown initial state, and require them to match. This is needed when e^{λT}
   is so large that a single integration loses all its digits (Stoer–Bulirsch
   §7.3; Sánchez et al. 2004).
6. **Newton in loop space.** Write the orbit as a Fourier series and apply
   Newton to the Euler–Lagrange equations (the gradient of the action). This is
   the same idea in a different space. It fits the action-minimization side of
   the project, and is not covered here.

## 5. The Poincaré return map

**Section.** Choose a function g with Σ = {g = 0}, transversal to the flow:
∇g · X ≠ 0 on Σ. For x ∈ Σ, the **return time** τ(x) is the time of the first
(or k-th) crossing back into Σ in the same direction, and

    P(x) = φ_{τ(x)}(x).

Fixed points of P are exactly the periodic orbits through Σ, with period τ(x).

**What the section removes.**
- **Time shift:** each orbit meets Σ at isolated points, so the direction along
  the orbit is gone.
- **The period:** it is no longer an unknown, because τ is determined by x.

**Derivative of P.** Differentiate g(φ_{τ(x)}(x)) = 0 by the implicit function
theorem:

    Dτ = −∇g·Dφ_τ / (∇g·X),
    DP = (I − X ∇gᵀ / (∇g·X)) · Dφ_τ        (evaluated at P(x)).

The bracket is the projection onto TΣ along X. The section map's derivative is
the flow derivative, corrected for the fact that nearby points hit Σ at
slightly different times.

**Landing exactly on Σ.**
- Hénon (1982): when g changes sign during a step, switch the independent
  variable from t to g and take one integration step to g = 0.
- Alternative: root-find g on the step's dense-output polynomial.

Our DOP853 already has the dense output and `rewind()` needed for either.

**Energy and rotation.** P commutes with rotation and preserves H and J. So it
passes down to the reduced section: fix H and J, quotient by rotation. On the
reduced section the trivial multipliers are gone. The 4×4 matrix DP has as
eigenvalues the **four nontrivial Floquet multipliers**, in reciprocal pairs.
That gives a free consistency check.

## 6. Relative periodic orbits and the reconstruction phase

A fixed point x of the reduced map P is a periodic orbit **in the reduced
space**. Back in the inertial frame, after one return the orbit has turned
through an angle θ, the **reconstruction phase**: geometric plus dynamic phase
for the SO(2) action (Montgomery 1991; Marsden–Montgomery–Ratiu 1990).

- θ = 0 (mod 2π): truly periodic. Examples: Šuvakov's orbits and Li–Liao's
  free-fall orbits.
- θ ≠ 0: relative periodic, like Alex's Orbit and the Liao–Li–Yang families.
  The reduced fixed point is the right object to refine. θ then comes out as
  a byproduct.
- **Choreographies with J ≠ 0 (Simó's 345)** must be *truly* periodic in the
  inertial frame.
  - Fixed points of the reduced map come in one-parameter families in J,
    with θ varying along the family.
  - So J becomes an unknown and θ(J) = 0 becomes the extra equation. That
    makes 5 unknowns and 5 equations.

## 7. Using syzygies as the section

The proposed section is

    Σ = {signed area Δ = 0, Δ̇ > 0},

where Δ ∝ w₃ on the shape sphere. So Σ is the equator (collinear
configurations), crossed northward.

**Why this section is natural for us.**
- **Montgomery's theorem:** every zero-angular-momentum solution except
  Lagrange's equilateral one has infinitely many syzygies, assuming no
  collision (Montgomery 2007, and the earlier "Infinitely many syzygies",
  2002). So for J = 0 the section is *always hit*.
- The sequence of syzygy types (which body is in the middle) is already the
  symbolic dynamics used to name orbits (Montgomery 1998; free-group words in
  Šuvakov and Hristov).

**Dimension count, planar, equal masses.**

    12  phase space
    −4  center of mass: position and momentum            →  8
    −1  quotient by rotation: put the collinear line on the x-axis
    −1  the section itself (Δ = 0)                       →  6 numbers describe a point of Σ
    −1  fix J                                            →  5
    −1  fix H                                            →  4

The 6 numbers describing a point of Σ:
- **Positions:** three x-coordinates on the line, minus the center of mass,
  leave **2** (shape on the equator and size).
- **Velocities:** six components, minus total momentum, leave **4**.
- J is linear in the vertical velocities, and H fixes one more quantity.

That leaves 4 numbers. **Newton on the reduced map is a 4×4 linear solve at
each step**, so a finite-difference Jacobian costs only 4 extra integrations.

**The k-th return.** An orbit may cross Σ northward several times per period.
- Use P^k, where k is the number of northward syzygies in one published period.
  We count these from the published initial condition.
- k is also a sanity check: if it changes during refinement, the method has
  jumped to a different orbit.

**Things to watch.**
- **Tangency:** where Δ̇ = 0 on Σ, the orbit grazes the equator and the
  return time is discontinuous. We need to detect this.
- **Near-collisions:** binary collisions are also syzygies (points on the
  equator). Orbits that pass close to collision lose digits. These are the same
  orbits that failed our closure checks (Li–Liao A1: 8 of 30).
- **Unstable orbits:** the achievable residual is about ε · |λ_max|. If λ_max
  is large enough that single shooting loses everything, we need multiple
  shooting, which on a section means intermediate syzygies.

**What a refined record would look like:**
- (x on Σ, k, τ);
- H, J, θ;
- the four multipliers;
- the residual reached;
- the source, with its original values kept.

## 8. Questions to settle before coding

1. **Coordinates on Σ.** Which 4 numbers do we use?
   - The raw (x, v) on the line with H and J imposed by solving for one
     component?
   - Or shape-sphere quantities, giving an equator angle plus velocities?

   This choice affects conditioning and how readable the results are.
2. **Finite differences first, or straight to variational equations?** Finite
   differences are simpler to trust. The variational equations give stability.
3. **Tests that would convince us the refiner is correct:**
   - Truncate one of Hristov's 180-digit initial conditions to 8 digits,
     refine it, and recover the rest to about 1e-13.
   - Check that the multipliers come in reciprocal pairs.
   - Check that the refined figure-eight's multipliers match published values
     (Simó 2002; Galán et al. 2002; Roberts 2007).
   - Check that refining Alex's Orbit reproduces θ ≈ −52.709°.
4. **Order of work:** do J ≠ 0 choreographies (Simó) only after the J = 0 version
   works? (Recommended: yes.)
5. **Brake orbits:** for free-fall orbits, use symmetric half-period shooting
   instead? It is a square 3×3 system: two unknowns for the starting shape, the
   half period as the third, and three reduced velocity components that must
   vanish. It is simpler, but only covers that family.

## 9. Sources

**Newton's method and shooting in general**
- J. E. Dennis, R. B. Schnabel, *Numerical Methods for Unconstrained Optimization
  and Nonlinear Equations*, SIAM Classics, 1996. Newton convergence, inexact
  and finite-difference Jacobians.
- P. Deuflhard, *Newton Methods for Nonlinear Problems*, Springer, 2011. Damped
  and Gauss–Newton methods, the underdetermined case, periodic orbits by
  multiple shooting.
- J. Stoer, R. Bulirsch, *Introduction to Numerical Analysis*, Springer, §7.3.
  Single and multiple shooting.
- E. L. Allgower, K. Georg, *Introduction to Numerical Continuation Methods*,
  SIAM Classics, 2003. Pseudoinverse Newton, families of solutions.

**Periodic orbits, Poincaré maps, phase conditions**
- M. Hénon, "On the numerical computation of Poincaré maps," *Physica D* 5
  (1982) 412–414. Landing exactly on the section.
- T. S. Parker, L. O. Chua, *Practical Numerical Algorithms for Chaotic
  Systems*, Springer, 1989. Shooting, Poincaré maps, variational equations;
  very hands-on.
- R. Seydel, *Practical Bifurcation and Stability Analysis*, Springer, 3rd ed.
  2010. Periodic orbits, monodromy, the multiplier 1.
- Yu. A. Kuznetsov, *Elements of Applied Bifurcation Theory*, Springer,
  ch. 10. Numerical continuation of periodic orbits, phase conditions.
- P. Cvitanović et al., *Chaos: Classical and Quantum* (ChaosBook.org).
  Chapters on finding periodic orbits and on symmetry reduction (slices,
  relative periodic orbits); the closest in spirit to what we are doing.
- J. Sánchez, M. Net, B. García-Archilla, C. Simó, "Newton–Krylov continuation
  of periodic orbits for Navier–Stokes flows," *J. Comput. Phys.* 201 (2004)
  13–33.
- D. Viswanath, "Recurrent motions within plane Couette turbulence," *J. Fluid
  Mech.* 580 (2007) 339–358. Newton for relative periodic orbits, with the
  rotation (shift) as an unknown.

**Hamiltonian structure, Floquet multipliers, the energy degeneracy**
- K. R. Meyer, G. R. Hall, D. Offin, *Introduction to Hamiltonian Dynamical
  Systems and the N-Body Problem*, Springer, 2nd ed. 2009. Why integrals force
  multipliers equal to 1, and why multipliers come in reciprocal pairs.
- F. J. Muñoz-Almaraz, E. Freire, J. Galán, E. Doedel, A. Vanderbauwhede,
  "Continuation of periodic orbits in conservative and Hamiltonian systems,"
  *Physica D* 181 (2003) 1–38. The unfolding-parameter fix for the energy
  degeneracy.
- R. L. Devaney, "Reversible diffeomorphisms and flows," *Trans. AMS* 218
  (1976) 89–113. Reversing symmetries, the basis of symmetric shooting.

**Reduction and the reconstruction phase**
- R. Montgomery, "How much does the rigid body rotate? A Berry's phase from the
  18th century," *Am. J. Phys.* 59 (1991) 394–398.
- J. E. Marsden, R. Montgomery, T. Ratiu, *Reduction, Symmetry, and Phases in
  Mechanics*, Memoirs AMS 88, no. 436 (1990).

**Syzygies and the three-body problem**
- R. Montgomery, "The N-body problem, the braid group, and action-minimizing
  periodic solutions," *Nonlinearity* 11 (1998) 363–376.
- R. Montgomery, "Infinitely many syzygies," *Arch. Ration. Mech. Anal.* 164
  (2002) 311–340.
- R. Montgomery, "The zero angular momentum three-body problem: all but one
  solution has syzygies," *Ergodic Theory Dynam. Systems* 27 (2007) 1933–1946.

**Stability of the figure-eight (test values for the multipliers)**
- C. Simó, "Dynamical properties of the figure eight solution of the
  three-body problem," in *Celestial Mechanics* (Chenciner, Cushman, Robinson,
  Xia, eds.), *Contemp. Math.* 292 (2002).
- J. Galán, F. J. Muñoz-Almaraz, E. Freire, E. Doedel, A. Vanderbauwhede,
  "Stability and bifurcations of the figure-8 solution of the three-body
  problem," *Phys. Rev. Lett.* 88 (2002) 241101.
- G. E. Roberts, "Linear stability analysis of the figure-eight orbit in the
  three-body problem," *Ergodic Theory Dynam. Systems* 27 (2007) 1947–1963.

**How the published orbits were found (what we would be refining)**
- M. Šuvakov, V. Dmitrašinović, "Three classes of Newtonian three-body planar
  periodic orbits," *Phys. Rev. Lett.* 110 (2013) 114301. Gradient descent on
  a return-distance function.
- X. Li, S. Liao, "More than six hundred new families of Newtonian periodic
  planar collisionless three-body orbits," *Sci. China Phys. Mech. Astron.* 60
  (2017) 129511. Newton–Raphson with high-precision "clean numerical
  simulation."
- I. Hristov et al., arXiv:2210.00594 (2022). High-precision Newton refinement;
  the 180-digit choreographies used as ground truth.
- A. Chenciner, R. Montgomery, "A remarkable periodic solution of the
  three-body problem in the case of equal masses," *Ann. of Math.* 152 (2000)
  881–901.
- C. Moore, "Braids in classical dynamics," *Phys. Rev. Lett.* 70 (1993) 3675.

Data for all of the above: `data-sources.md`.

*The citations are from memory and have not yet been checked against the
papers. Check page numbers and section numbers before relying on them.*
