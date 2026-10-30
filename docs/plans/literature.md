# Literature notes for the toolkit

Collected 2026-10-30 from four literature sweeps. Purpose: the formulas,
conventions, algorithms, and reference values the code needs, plus open
questions where computation could help. Detail is in the papers; this is
what we'll actually use.

**How far to trust each item:**
- **[checked]**: independently re-derived or re-computed in this session.
- **[num]**: checked numerically during the sweep, not yet re-checked.
- **[paper]**: as published, not re-checked.
- **[derived]**: derived during the sweep (not in a paper), checked
  numerically.

Several published formulas contain typos, which are flagged below. **Never
copy a formula into code without a test.**

See also [papers.md](papers.md) for the two target papers.

---

## 1. Shape sphere and syzygies (3 bodies)

Main sources: Montgomery, *The three-body problem and the shape sphere*
(arXiv 1402.0841); Moeckel–Montgomery, *Symmetric regularization, reduction
and blow-up* (1202.0972); Moeckel–Montgomery, *Realizing all free homotopy
classes* (1412.2263); Montgomery, *Infinitely many eclipses* (math/0110300);
Montgomery, *The only syzygy-free solution is Lagrange's* (math/0601269).

### Two shape maps: implement both, keep them distinct

**(a) Mass-metric Hopf map** (Montgomery 2015). This one is metrically
correct.
- `μ1 = m1m2/(m1+m2)`, `μ2 = m3(m1+m2)/M`.
- `Z1 = √μ1 (q1 − q2)`, `Z2 = √μ2 (q3 − (m1q1+m2q2)/(m1+m2))`.
  Then `I = |Z1|² + |Z2|²`. (The paper prints `μ1` inverted.)
- `w1 = ½(|Z1|² − |Z2|²)`, `w2 + i w3 = Z1 Z̄2`. Then `|w| = I/2` [checked].
- `w3 = 2√(m1m2m3/M) · Δ`, where `Δ = ½(q2−q1)∧(q3−q1)` is the signed area
  [num]. Syzygy ⇔ `w3 = 0`.
- Metric `ds² = |dw|²/(2|w|)`: a cone over a round sphere of radius ½.
  Saari: `K = |P|²/2M + J²/2I + |ẇ|²/(2I)`.
- Distances: `r_ij² = (|w| − w·b_ij)/μ_ij`, with `μ_ij = m_i m_j/(m_i+m_j)` and
  `b_ij` the unit vector of the ij-collision ray [num, random masses]. Compute
  `b_ij` as the image of any configuration with `q_i = q_j`; don't hard-code it.
- Zero-angular-momentum reduced Lagrangian:
  `L = |ẇ|²/(4|w|) + Σ c_ij / √(|w| − w·b_ij)`, with `c_ij = m_i m_j √μ_ij`.
- Lagrange points are **not** at the poles unless the masses are equal.

**(b) Equilateral coordinates** (M–M 1202.0972, Ex. 4/6). Mass-independent,
with `L±` at the poles and collisions at the cube roots of unity. Best for
pictures and syzygy geometry.
- `ω = e^{2πi/3}`; `X12 = q1−q2`, `X31 = q3−q1`, `X23 = q2−q3`.
- `ξ1 = (X12 + ω̄X31 + ωX23)/3`, `ξ2 = −(X12 + ωX31 + ω̄X23)/3`.
- `w1 + i w2 = 2 ξ̄1 ξ2`, `w3 = |ξ1|² − |ξ2|²`; `|w| = I1 = (r12²+r23²+r31²)/3` [num].
- `w3/|w| = −z`, where `z = 4Δ/(√3 I1)` is the mass-independent height
  (`±1` at equilateral, `0` at syzygy) [num]. **Note the sign.**
- `r12² = |w| − w1`, `r31² = |w| + ½w1 + (√3/2)w2`,
  `r23² = |w| + ½w1 − (√3/2)w2` [num]. The paper prints the `w2` signs swapped.

**Equal masses, convention (a), unit vectors:**
- `B12 = (−1,0,0)`, `B23 = (½,−√3/2,0)`, `B13 = (½,√3/2,0)`.
- `E3 = (1,0,0)`, `E1 = (−½,√3/2,0)`, `E2 = (−½,−√3/2,0)`.
- `L± = (0,0,±1)`.

Unequal-mass test (masses 1, 2, 10): `B23 = (0.4444, −0.8958, 0)`,
`B13 = (−0.2121, 0.9772, 0)`, `L+ = (−0.45833, 0.16796, 0.87277)` [num].

**Pitfalls.** Papers differ on:
- the sign of the Jacobi vectors;
- which axis carries the area (`w3`, or `w2` in M–M Ex. 5);
- `|w| = I/2` vs `I` vs `I1`;
- whether `K` means twice the kinetic energy;
- the name "colatitude", which in these papers means latitude.

The `coords` module needs one documented convention and conversion tests.

### Syzygies

- **Type:** the label of the body in the middle. Robust test: the middle
  body is the one *not* in the longest pair.
- **Event function:** the signed area `Δ`; the crossing direction is `sign(dΔ/dt)`.
- **Reduction:** cancel adjacent equal letters with a stack (121123 → 1223 →
  13), cyclically for periodic orbits. Reduced periodic sequences correspond
  2:1 to free homotopy classes, distinguished by the direction of the first
  crossing.
- **Tests:**
  - figure-eight word `123123`;
  - Lagrange has the empty word;
  - for `J = 0` orbits, `z(t)` has exactly one nondegenerate critical point
    between consecutive zeros (Infinitely Many Eclipses).
- **Theorem** (math/0601269): at `J = 0`, `H < 0`, every solution except
  Lagrange's homothety has a syzygy.

### Reduced and regularized equations

- **Any `J`, affine Jacobi `z = x+iy`** (1202.0972, eq. 51):
  - `ẋ = (1+|z|²)² α / r²`
  - `α̇ = V_x/r − 2(1+|z|²)|ζ|² x / r² + 2μβ/r²`
  - and the same for `y`, `β` with `−2μα/r²`.
  - `μ` here is the angular momentum.
- **McGehee blow-up**, any N, d (2609.32088; MMV eq. 22). With `dτ = r^{−3/2} dt`:
  - `r′ = rν`, `ν′ = H̃ + ½|w|²`, `s′ = w`
  - `w′ = ∇_T U(s) − νw − ½|w|² s`
  - `H̃ = ½(ν²+|w|²) − U(s) = rh`
  - Equilibria are central configurations; eigenvalues
    `λ± = −ν₀/4 ± ¼√(ν₀² + 16a)` for Hessian eigenvalues `a`.
- **Lemaître / Levi-Civita on each `X_ij = z_ij²`** regularizes all three binary
  collisions at once (1202.0972 §6.3, eq. 95–96). With
  `f(r) = r^{3/2}/(1+r)^{3/2}` the flow is complete. This is a candidate for
  long brake/syzygy runs.

---

## 2. Choreographies and periodic orbits

Main sources:
- Simó, *New families of solutions in N-body problems* (2001)
- Chenciner–Gerver–Montgomery–Simó, *Simple choreographic motions* (2002)
- Kapela–Zgliczyński (math/0304404); Kapela–Simó (2007)
- Šuvakov–Dmitrašinović (1303.0181); Li–Liao (1705.00527, 1709.04775); Hristov et al. (2203.02793)
- Montaldi–Steckles (1305.0470); Ferrario–Terracini (math-ph/0302022); SymOrb.jl (2410.17861)
- Chenciner–Féjoz–Montgomery, *Rotating eights*; Calleja–Doedel–García-Azpeitia (1702.03990)

### Finding: action minimization (Simó; CGMS; SymOrb)

- **Basis:** Fourier, `T = 2π`, with coefficients `N | k` zeroed (center of mass).
- **Quadrature:** trapezoid on equispaced nodes, a multiple of N. This is
  spectral for analytic loops; integrate only over `[0, T/N]` or a
  fundamental domain.
- **Size and optimizer:** 10³–10⁴ parameters; gradient descent, BFGS or CG.
  The action is "very flat, with lots of extrema". Near close approaches
  thousands of harmonics are needed.
- **SymOrb.jl** is the closest existing tool to our plan:
  - The path lives on a fundamental domain `[0, π]`: a linear interpolation
    between endpoints projected onto the fixed subspaces, plus `Σ A_k sin kt`.
  - Constraints are enforced by projectors, which also apply to the gradient
    and Hessian.
  - BFGS for minima, trust-region Newton for saddles.
  - Its input is TOML: action type, generators as (O(d) matrix, permutation
    cycle), masses, rotating frame.

### Refining: shooting (Simó; Kapela–Simó)

- **Newton on the closing map:** `G(Z) = Φ(T/N, Z) − S(Z)` (S = cyclic
  relabelling), with variational equations. Use multiple shooting near
  close approaches.
- **Phase conditions without unfolding parameters** (Kapela–Simó):
  - Fix `T = 2π`, remove one body by the center of mass, and fix `y1 = ẋ1 = 0`.
  - Drop two closing equations to get a square system.
  - Closure of the dropped coordinates follows from energy and angular
    momentum (if `∂J/∂c` is invertible).
- **Alternative:** unfolding parameters with integral phase conditions
  (AUTO style, Calleja et al.).
- **Validate unstable orbits by the one-period shooting residual, never by
  long integration.** Liao showed 7 of Šuvakov's 15-digit initial conditions drift.

### Stability

- The eight is linearly stable (only under relative mass changes ~10⁻⁵, and for
  potential exponent `a ∈ [0.86, 1.23]`); the other choreographies found were unstable.
- The trivial eigenvalue 1 comes in Jordan blocks. The energy-scaling block is
  `e1 = X_H`, `e2 = (−⅔x, ⅓ẋ)`. **Deflate analytically.** A naive numerical
  Jordan form "may lead to ludicrous results" (Rotating Eights).
- **Kapela–Simó trace test** for the reduced 8×8 monodromy:
  - `α = tr M`, `β = Σ_{i<j}(a_ii a_jj − a_ij a_ji)`.
  - `T1, T2` are the roots of `T² − (α−4)T + β − 4α + 8 = 0`.
  - Stable iff both are real and `|T_i| < 2`.

### Precision lessons

- **Doubles are enough** for the eight and most of Simó's choreographies
  (closing error ~10⁻¹²).
- **Doubles plus adaptive integration missed about ⅓ of Li–Liao's unstable
  orbits.** Li–Liao used multiprecision Taylor ("clean numerical simulation",
  100 digits).
- **Rigorous stability of the eight needs more than doubles** (Kapela–Simó:
  100-bit intervals) because its eigenvalues are close to 1.
- **Consequence:** an optional double-double verification mode for unstable
  orbits is worth keeping in reserve.

### Symmetry-group formalism (compare [symmetry.md](symmetry.md))

**Ferrario–Terracini / SymOrb** use an abstract finite group `G` with three
homomorphisms:
- `τ: G → O(2)` acting on the time circle,
- `ρ: G → O(d)` acting on space,
- `σ: G → Σ_n` acting on labels.

A loop is fixed if `ρ(g) x_{σ(g⁻¹)(i)}(t) = x_i(τ(g)t)`. The action type
(cyclic, brake, dihedral) comes from `G/ker τ`. Key results:
- The action restricted to symmetric loops is coercive iff `X^G = 0`.
- If the rotating circle property holds, minimizers are collision-free.

**Montaldi–Steckles** use elements `(A, σ, τ) ∈ O(2) × S_n × Ô(2)` with period 1.
Left action:
`((A,σ,τ)·u)(t) = (A,σ)·u(τ⁻¹ t)`, with `(A,σ)·z = (A z_{σ⁻¹(1)}, …)`.

They classify all planar choreography groups:
- `C(n,k/ℓ)`, `D(n,k/ℓ)`;
- for odd n, `C′(n,2)`, `D′(n,1)`, `D′(n,2)`;
- **the eight is `D′(3,2)`, order 12**, matching our worked example.

Their Table 2.1 gives the Fourier constraints for each group. These are
ready-made tests. (The `C′(n,2)` row likely lost a conjugate bar in text
extraction: `ζ_{−r} = (−1)^r ζ̄_r`.)

**Our open format question.** Steve wasn't keen on our element format. The
abstract-group-plus-homomorphisms presentation (Ferrario–Terracini) and the
Montaldi–Steckles named families are both alternatives with literature
behind them.

### Continuation

- **Rotating Eights:** families Γ₁ (Marchal P12), Γ₂, Γ₃ (Hénon) in the
  rotating-frame speed ω.
  - Γ₁ is unstable for ω ≠ 0; Γ₂ is stable until ω ≈ 0.092; Γ₃ until ω ≳ 0.6.
  - Monodromy computed in extended precision (Odex).
- **Calleja–Doedel–García-Azpeitia:** choreographies arise as ℓ:m
  resonant orbits along Lyapunov families from the rotating n-gon. They use
  augmented equations with unfolding parameters and integral phase conditions.

---

## 3. Integrators

Main sources:
- IAS15 (1409.4779); Pham–Rein–Spiegel step criterion (2401.02849); REBOUND source
- DOP853 (Hairer–Nørsett–Wanner; SciPy source)
- Antoñana et al. (1702.03354, 2001.01221); Preto–Tremaine (astro-ph/9906322)
- Boekholt et al. (1411.6671, 2109.07013); Szebehely–Peters 1967

### Recommended build order

1. **DOP853**: the generic workhorse.
   - Order 8, 12 new evaluations per step, order-7 dense output (3 extra
     evaluations when requested).
   - Works on any first-order system: Cartesian, shape sphere, McGehee,
     Levi-Civita, time-renormalized, and augmented with variational equations.
   - Add compensated summation to the state update.
   - Keep variational components out of the error norm.
2. **IAS15**: order 15 Gauss–Radau for `y″ = F`.
   - Predictor-corrector on 7 nodes; converged when the change in `b6` is
     `< 1e-16` relative to the acceleration.
   - Use the PRS23 step criterion (accel/jerk/snap based).
   - Kahan summation everywhere.
   - Gives machine-precision Cartesian runs (Brouwer's law) and serves as the
     **reference solution** for validating everything else.
3. **Gauss–Legendre IRK** (s = 6–8), or log-Hamiltonian leapfrog with
   Gragg–Bulirsch–Stoer extrapolation, for symplectic or regularized long runs.
   - Use the Antoñana fixes for Gauss–Legendre: machine-number coefficients
     with `μ_ij + μ_ji = 1` exactly, iterate to a fixed point (not to a
     tolerance), compensated sums.
   - A Taylor method for the specific 3-body field is optional, later.

### Regularization

- **Separate ODE systems with physical time `t` as a state variable**, plus maps
  to and from Cartesian coordinates. Never baked into an integrator.
- **Cheapest option (Antoñana 2020):** global time renormalization
  `dt/dτ = s(q,v)`, with
  `s = [Σ (|v_i−v_j|/r_ij)² + Σ (m_i+m_j)/r_ij³]^{−1/2}`, and a fixed step
  in `τ`. On Pythagorean, energy error went from 6e-12 to 1e-14 for the same
  number of steps.
- **Levi-Civita** (`z = u²`, `dt = |z| ds`) for close binaries; Lemaître for all
  three at once.
- **Why adaptive steps break symplecticity:** the map `z ↦ M_{h(z)}(z)` isn't
  symplectic. The fix is a time transformation in extended phase space
  (Preto–Tremaine).

### Events

- **Locate:** event functions `g(t,y)` are evaluated on dense output. Sample
  4–8 interior points per step, because a syzygy can occur twice during a fast
  binary passage. Bracket each sign change, then refine with Brent or Illinois.
- **Land on the event:** re-step exactly from `t_n` to `t*`, so the state has
  full order rather than dense-output order.
- **Options:** direction filters, terminal vs non-terminal events, and ignore
  the root at the restart point.
- **Under regularization:** find the root in `τ` and read `t` from the state.

### JavaScript notes

- JS doubles are strict IEEE with no fused multiply-add contraction, so
  results are reproducible.
- `Math.pow` and `Math.hypot` aren't guaranteed correctly rounded. Use
  `r2*Math.sqrt(r2)` for `r³`.
- Store method constants exactly, as rationals or hi+lo pairs.

### Pythagorean problem (stress test)

Setup, at rest, `G = 1`:
- `m = 3` at `(1, 3)`, `m = 4` at `(−2, −1)`, `m = 5` at `(1, −1)`.
- `E = −769/60` [checked].

Reference behaviour (Szebehely–Peters 1967, partly via OCR; Boekholt et al.):
- **Global closest approach:** `r23 ≈ 4e-4` at `t ≈ 15.8299236`.
- **Near-return to the start:** `t ≈ 31.66`.
- **Escape:** mass 3 escapes after `t ≈ 60`, leaving masses 4 and 5 as a
  binary (period ≈ 0.9).
- **Limits of doubles:** a double-precision trajectory is not expected to
  match beyond `t ≈ 60`; the Lyapunov time is ≈ 4.3.

Tests:
- the `t ≈ 15.83` minimum;
- energy conservation through `t = 63`;
- the qualitative escape outcome.

---

## 4. Jacobi–Maupertuis geometry, collisions, central configurations

Main sources: Montgomery, *Halfway between Heaven and Hell* (2603.18434);
Montgomery, *Metric cones, N-body collisions, Marchal's lemma* (1804.03059);
Moeckel–Montgomery–Sánchez Morgado, *Free time minimizers* (1705.00723);
Montgomery–Yu, *Approach to total collision in the spatial 4-body problem*
(2609.32088); Montgomery, *Dropping bodies* (2207.02582); Polimeni–Terracini
(2310.06360). The "[14]" cited in the finite-diameter paper (*Brake orbits fill
the N-body Hill region*, RCD 2023) is not on arXiv.

### Closed forms (test values)

Write `Û(s) = √I · U` on the mass sphere `I = 1`, and `h = −E > 0`.

- **JM distance from total collision to the Hill boundary:**
  `d_E(∂M, 0) = π Û_min / √(2h)` [checked: integral
  `∫₀^{Û/h} √(2(Û/r − h)) dr = πÛ/√(2h)`; equality along the homothetic
  ray of a minimal central configuration].
  - Equal masses, N = 3: `3π/√(2h)` = 6.6643244 at `E = −1`.
- **Zero energy:** the JM length of a central-configuration ray from 0 to
  radius `r` is `2√(2Ûr)` [derived].
- **Homothetic brake orbit from rest at size `r₀`** [derived]:
  - collision time `T = (π/2) r₀^{3/2}/√(2Û)`;
  - action `A = (3π/(2√2))√(Û r₀) = (3/2)(πÛ)^{2/3} T^{1/3}`.
- **Parabolic homothetic orbit:** `γ(t) = (9U(c)/2)^{1/3} c t^{2/3}` with
  `I(c) = 1` [paper].
- **Virial identity**, any periodic Newtonian orbit: `A = 3|E|T` [checked on the eight].

### Central configurations (`Û` at `I = 1`)

| Masses | Configuration | `Û` | Status |
|---|---|---|---|
| 1,1,1 | Lagrange (minimum) | 3; general masses `(Σ m_i m_j)^{3/2}/√M` | checked (equal masses) |
| 1,1,1 | Euler | `5/√2` = 3.5355339059 | checked |
| 1,2,3 | Lagrange | 14.8940704085 | num |
| 1,2,3 | Euler, 2 in middle | 17.1108237257 (`r` = 0.7806718588) | num |
| 1,2,3 | Euler, 1 in middle | 17.5365203583 | num |
| 1,2,3 | Euler, 3 in middle | 16.7733133931 | num |
| 1,1,1,1 | square (minimum) | `4√2 + 2` = 7.6568542495 | checked |
| 1,1,1,1 | isosceles triangle + interior | 8.196080629 | num |
| 1,1,1,1 | equilateral + center | `3 + 3√3` = 8.1961524227 | checked |
| 1,1,1,1 | collinear | 9.679004152 | num |

The two near-equal N = 4 values (differing by 7e-5) make a good resolution
test.

**Computing them:**
- **Euler quintic** (mass 2 in the middle, bodies at 0, r, 1+r): the positive root of
  `(m2+m3)r⁵ + (2m2+3m3)r⁴ + (m2+3m3)r³ − (3m1+m2)r² − (3m1+2m2)r − (m1+m2) = 0`.
- **General:** Newton on `∇U + (U/I) q = 0`, or critical points of the
  scale-invariant `I·U²`.

### Brake orbits and recent questions (*Halfway between Heaven and Hell*, 2026)

- **"Lost theorem":** every point of the Hill region lies on a brake orbit
  (via a JM minimizer to the collapsed Hill boundary).
- **Thickness of an orbit:** the smallest `k` with
  `2h/(1+k) ≤ U ≤ 2h/(1−k)`.
  - **Q3:** how do the periodic orbits of thickness ≤ k, and their braid
    types, grow with k?
- **Q4, mountain pass:** loops on the Hill boundary and loops shrunk to 0 both
  have JM length 0. Min-max over families joining them should give periodic
  orbits in any braid class.
- ***Dropping Bodies*:** if `q(T/2) = F(q(0))` for a symmetry `F`, then
  `q(T/4)` is fixed by `F` (a syzygy if `F` is a reflection).
  - "Mystery one": 12 of Li–Liao's 30 periodic brake orbits have congruent
    brake triangles. Is that fraction stable?
- **Free-time minimizers** (1705.00723): Euler central configurations spiral iff `ν > 1/8`, where
  `ν = [m1(1+3r+3r²) + m3(3r³+3r⁴+r⁵)] / [(m1+m3)r² + m2(1+r)²(1+r²)]`.
  - In the spiraling mass range, free-time minimizers tend to Lagrange.

### Numerical caveats

- The JM integrand `√(U − h)` has an infinite derivative at the Hill boundary.
- Conjugate points cluster near the boundary (1407.7163), so long grazing JM
  geodesics are not minimizing.

---

## 5. Figure-eight reference values (m = 1, G = 1)

| Normalization | Data | Status |
|---|---|---|
| **T = 2π, Euler start** (Rotating Eights §4.4). Bodies 1, 2 at `±q`, body 3 at the origin with velocity `v`; bodies 1, 2 with `−v/2` | `q = (0.965631465375792, 0.241991664955778)`, `v = (−0.934516204162903, 0.866687230530148)` | **checked:** closes to 2e-13 (RK4, 4·10⁵ steps). `E = −1.292970857122`, `A = 24.37192648`, `= 3\|E\|T` |
| `r1 = (−1,0)`, `r2 = (1,0)`, `r3 = 0`; `v1 = v2 = v`, `v3 = −2v` (Li–Liao) | `v = (0.3471168881, 0.5327249454)`, `T = 6.3259139829` | **checked:** closes to 1.8e-11. `E = −1.287141995633`, `A = 24.42704864` |
| Same, rigorous enclosure (Kapela–Zgliczyński) | `v_x ∈ [0.347116886243943, 0.347116889993313]`, `v_y ∈ [0.532724941587373, 0.532724949187495]` | paper |
| Stability angles, `λ = e^{±2πiν}` (Hristov 2022) | `ν1 = 0.298092529004750122423759217553`, `ν2 = 0.00842272470813137798255957006197` | paper; Simó's 8-digit values agree |
| Reduced syzygy word | `123123` | paper |

Other choreographies and Šuvakov–Dmitrašinović orbits with published initial
conditions are in the sweep notes. **Prefer the Li–Liao values over
Šuvakov's 15-digit ones:** the latter close only to ~1e-3.

| Orbit | Value at T = 2π (Simó / CGMS) | Status |
|---|---|---|
| Square, n = 4 | `A = 36.613230` | paper |
| Pentagon, n = 5 | `A = 58.308755`, `E = −3.093376` | paper |
| Gerver SuperEight (4 bodies) | `A = 48.510294` | paper |

---

## 6. Numerical experiments the toolkit should make possible

From the papers above, roughly in order of how soon we could run them:

1. **The syzygy map** (Moeckel–Montgomery–Venturelli Fig. 5), live over the shape sphere.
2. **Conjecture 1 of Brake-to-Syzygy:** `İ < 0` from the brake instant to the first syzygy.
3. **Finite-diameter conjecture, N = 3:** the distance to the Hill boundary on
   shape space, `d`, solves the eikonal equation `|∇_w d|² = (U − h)/|w|` with
   `d = 0` on `{U = h}`. Solve it by fast marching, or by shooting brake orbits
   and recording accumulated JM length. Check that `sup d = 3π/√(2h)` for
   equal masses, then try unequal masses. (Truncate the unbounded
   binary-collision "pipes".)
4. **Periodic brake orbits** via orthogonal syzygy hits; "Mystery one"
   (congruent brake triangles).
5. **Thickness** of known periodic orbits (Q3); **mountain pass** for braid
   classes (Q4).
6. **Figure-eight family:** Hénon / rotating eights, mass and exponent
   continuation with stability.
