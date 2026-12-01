# Escape engine, Part I: the foundation

Second version, 2026-11-23 (Pacific). Status: **for Steve's review, after an item-by-item check of this
version against the third review. Nothing in it is built.**

Part I is a library: numbers, names of starts, the start map, the equations, the integrator, landing on a
time, derivatives at fixed time, stretch, and the escape formulas as functions of a state. It contains no
verdicts. Verdicts, "definite", the time to report, the per-start kernel, the record, the runner,
comparison of precision levels and all experiments are **Part II**, a draft
(`docs/plans/escape-engine.md`) with open objections, to be finalized after Part I exists.

This document supersedes, in that draft: §2, §3.1–3.6, §5.1–5.6 and §6.

Reviews are recorded in `docs/plans/escape-engine-audit.md` and cited as "audit A§x" (first review),
"audit R§x" (second), "audit P n" (third, items P1–P44). §9 says what was done with every third-review
item and every earlier item in Part I's scope.

## 0. Rules

1. **Clean room.** The engine lives in `escape-engine/` and imports nothing from `slop/`, `src/` or any
   earlier script. Earlier code may be read. A comparison with it may be run and reported, never as a
   pass condition.
2. **Specified before written.** Code is written from this document. Where the document is silent the
   question is brought back, not guessed.
3. **Every test row states its truth and where the truth comes from, and a pass condition with literal
   numbers.** A row whose truth is produced by the engine is labelled **[consistency]**; such a row can
   reveal an error but establishes nothing by passing.
4. **A tolerance that fails is examined, not loosened.** The cause is found, and any changed number is
   recorded here with its reason.
5. **Nothing inherited silently** (§8).
6. **Every test writes its measured value and its bound** to `output/escape-engine/tests/`, one line per
   row and case, so results can be read later without rerunning.

## 1. Notation and definitions

Each symbol has one meaning. Bodies are numbered 1, 2, 3. The gravitational constant is 1.

| symbol | meaning |
|---|---|
| m₁, m₂, m₃; M | masses; their sum |
| **EQ**, **UN**, **ST** | the mass sets (1, 1, 1), (1, 2, 3.5), (1, 0.01, 0.01). Production uses EQ |
| q_i, q̇_i | position and velocity of body i (plane vectors). Velocities are always written q̇ |
| **y** | the state (q₁, q₂, q₃, q̇₁, q̇₂, q̇₃), 12 numbers, centre of mass at rest at the origin |
| r_ij | distance between bodies i and j |
| U_pot, K_kin, H | Σ m_i m_j / r_ij; ½ Σ m_i \|q̇_i\|²; K_kin − U_pot |
| (u, v); ρ_d; θ | disk coordinates; ρ_d² = u² + v²; θ = atan2(v, u) |
| **s** = (s₁, s₂, s₃) | a unit vector, a point of the shape sphere |
| (L, a, b); ξ, η | a lattice name; ξ = a/2^L, η = b/2^L |
| NT; BT | the number type of a computation; its base type (Float64 or Double64). In tests NT may also be `BigFloat` at 256 bits |
| dbl, ddbl | Float64; Double64 |
| ulp | the rounding unit of BT: 2⁻⁵² for dbl, 2⁻¹⁰⁴ for ddbl |
| plain | not carrying derivatives |
| tol | the integrator's tolerance |
| w | the integrator's independent variable (the time t in the Cartesian chart, τ in a Levi-Civita chart) |
| h; ℓ | length of a step of the main sequence; length of a landing step |
| K₁ … K₁₃ | derivative evaluations (stages) of one step |
| k; (i, j) | the body singled out; the other two, the pair |
| M_p, m_pair, m_out | m_i + m_j; m_i m_j / M_p; M_p m_k / M |
| **r**; **R** | q_j − q_i; q_k − (centre of mass of i and j) |
| z; χ; **f** | Levi-Civita variable, **r** = z² as complex numbers; the pair's Kepler energy per unit reduced mass; the tidal acceleration |
| E_tot | the total energy used as a parameter of a chart |
| ε; Λ; U_t | hierarchy ratio; escape margin; tidal unit (§3.6) |
| σ₁ ≥ σ₂ | singular values of the scaled position Jacobian (§3.5) |
| g₁₁, g₁₂, g₂₂ | entries of JᵀJ (§3.5) |
| Γ | a growth factor used to scale a test tolerance (§4) |
| Bnd | the test bound of §4 |
| cond | a conditioning factor of the start map: max(4, largest \|q_i\| / smallest r_ij) |

**Disk and start map.** For ρ_d² < 2: **s** = (u φ, v φ, 1 − ρ_d²/2) with φ = √(1 − ρ_d²/4): the inverse
Lambert azimuthal equal-area projection about **s** = (0, 0, 1). With Z₁ = √μ₁ (q₁ − q₂) and
Z₂ = √μ₂ (q₃ − c₁₂) as complex numbers (c₁₂ the centre of mass of bodies 1 and 2,
μ₁ = m₁m₂/(m₁ + m₂), μ₂ = m₃(m₁ + m₂)/M), the shape of a configuration is **s** = **w**/|**w**|,
**w** = (½(|Z₁|² − |Z₂|²), Re(Z₁ Z̄₂), Im(Z₁ Z̄₂)). The start map takes

    Z₁ = √(½(1 + s₁)),   Z₂ = ½ (s₂ − i s₃) / Z₁        (Z₁ real and positive, |Z₁|² + |Z₂|² = 1),

places the centre of mass at the origin, and multiplies all positions by the U_pot of that configuration,
so the triangle at rest has H = −1. Velocities are zero. Points with ρ_d² ≥ 2 are refused.

Singular points, on the rim: the inversion at s₁ = −1 (collision of bodies 1 and 2, θ = 180°); and the
scale factor is infinite at the three collision shapes. For EQ these are at θ = 180° (bodies 1, 2),
+60° (1, 3) and −60° (2, 3); for other masses the last two are elsewhere on the rim.

**The wedge** (EQ). −60° < θ < 0°: v < 0, v > −√3 u, 0 < ρ_d² < 2. Its edge θ = 0 is the isosceles
shapes r₁₃ = r₂₃; its edge θ = −60° is r₁₂ = r₁₃ and ends on the rim at the collision of bodies 2 and 3,
where the start state diverges. Inside the wedge r₂₃ < r₁₃ < r₁₂ and the triangle 1 → 2 → 3 is
counterclockwise. (Verified numerically at all 2,110 level-6 wedge points, audit third review.)

**Names.**
- *Lattice name* (L, a, b): integers, 0 ≤ L ≤ 30, meaning (u, v) = √2 (a, b) / 2^L. The reduced form has
  a or b odd, or is (0, 0, 0), the centre. Input with L ≤ 30 is reduced by halving while a and b are both
  even and L > 0. Arithmetic on names is checked 64-bit integer arithmetic (an overflow is an error).
  In the wedge: a > 0, b < 0, 3a² > b², a² + b² < 4^L.
- *Explicit name*: a pair of dbl values (u, v), written as hexadecimal floating-point literals. The point
  is that pair, exactly.

**State from a name.** For a lattice name, from exact integers I₃ = 4^L − a² − b² and
I₂ = 2·4^L − a² − b²: s₃ = I₃ / 4^L, s₁ = ξ √(I₂ / 4^L), s₂ = η √(I₂ / 4^L), evaluated in NT. With
derivative seeds (with respect to u and v): ∂ξ/∂u = ∂η/∂v = 1/√2, ∂(I₂/4^L)/∂u = −√2 ξ,
∂(I₂/4^L)/∂v = −√2 η, ∂s₃/∂u = −√2 ξ, ∂s₃/∂v = −√2 η, all formed in NT. For an explicit name
ξ = u/√2, η = v/√2 in NT and the same formulas with I₂/4^L replaced by 2 − ξ² − η² and I₃/4^L by
1 − ξ² − η².

**Mirror** (needs m₁ = m₂). The start (u, −v) is the start (u, v) with q₁′ = −conj(q₂),
q₂′ = −conj(q₁), q₃′ = −conj(q₃).

**Rotation** (needs EQ). The start at the disk point rotated by +120° has side lengths
(r₁₂′, r₁₃′, r₂₃′) = (r₁₃, r₂₃, r₁₂) of the original, that is q₁′ = q₃, q₂′ = q₁, q₃′ = q₂ up to a rigid
rotation of the plane; by −120°, q₁′ = q₂, q₂′ = q₃, q₃′ = q₁ up to a rigid rotation.

## 2. Layout, dependencies, interface

    escape-engine/
      Project.toml, Manifest.toml      committed
      src/                             one file per subsection of §3
      data/dop853.txt                  coefficients as decimal strings, one per line: a name with its
                                       indices (c i; a i j; b i; er i; bhh i), then the value; the
                                       published source is cited at the top of the file
      test/fast/                       under 2 minutes in total, one process; run on every change
      test/slow/                       run at the gate of each step; 60 CPU-minutes in total
      README.md

Package dependency: `DoubleFloats`. Standard library: `Test`, `Printf`. Test environment only:
`OrdinaryDiffEq` (for the method `Vern9`, a ninth-order method unrelated to DOP853).

The source contains no `muladd`, `@fastmath`, `@simd`, and no complex number type (a fast test searches
for them). Requirement: the same source, Julia version, package versions and machine give identical bits.

**Interface.** Everything a caller or a test may use:

| function | arguments → result |
|---|---|
| `reduce_name` | (L, a, b) → reduced name, or an error (L outside 0…30, overflow) |
| `in_wedge` | name → true or false |
| `start_state` | a lattice or explicit name; masses; NT; with or without derivative seeds → **y** in NT. Error if ρ_d² ≥ 2 |
| `select_chart` | positions; current chart; ρ_in; ρ_out → chart (Cartesian, or a pair). Pure |
| `rk_step` | right-hand side; w; state; h; K₁ → new state, e5, e3. Pure |
| `error_norm` | state; new state; e5; e3; h; tol → err (a dbl). Pure |
| `next_step` | err; h; whether the previous attempt was rejected → accept or reject, and the next h. Pure |
| `initial_step` | right-hand side; w; state; tol → h. Pure |
| `Integrator` | **y** (centre of mass at rest at the origin, else an error); masses; NT; tol; chart mode; ρ_in, ρ_out; reuse on or off → an integrator. The chart mode is `rule` (default), `cartesian` (never a chart), or `forced (i, j)` (that chart for the whole run, with **r** = q_j − q_i) |
| `step!` | integrator → `ok`, or a failure: `step too small`, `rejections` |
| `run_steps!` | integrator; a list of step lengths → takes exactly those steps with no error control (tests only) |
| `time`, `state`, `chart`, `counters` | integrator → the current time (in NT; carries ∇t); the Cartesian state in NT; the current chart; accepted, rejected, evaluations, landing evaluations, chart changes |
| `land` | integrator; t_land (a BT value) → the Cartesian state and the time at t_land, in NT; or a failure (§3.4) |
| `fixed_time` | a state in a derivative-carrying NT; its time; masses → the state with fixed-time derivative parts |
| `stretch` | a 6 × 2 matrix of position derivatives; size → σ₁, σ₂, direction (or "none") |
| `sideways` | the same matrix; the six velocity values → the projected matrix |
| `escape_quantities` | **y**; masses; k → the quantities of §3.6 ("none" for those undefined when E_pair ≥ 0) |

Integration is forward only (h > 0). Time reversal is done by negating velocities. Masses may include
m_k = 0 for the body not in a forced chart, or in the Cartesian chart (two-body tests); then M = M_p.

## 3. Components

### 3.1 Numbers

All numerical code is generic in NT.

`Dual{n_d, BT}`: a value in BT with n_d derivatives. Complete list of what is defined: construction from
a value and derivatives; accessors for value and derivatives; conversion and promotion from integers, dbl
and BT (derivatives zero); zero and one; +, −, ×, ÷ with both operands `Dual` or one a plain number on
either side; unary −; √; abs; min; max; comparisons; `isfinite`, `isnan`. Powers are written as repeated
products.

- The value part of every operation is computed by the same operation, in the same order, as for the
  plain type (÷ is a division, not a multiplication by a reciprocal). Hence values are identical in every
  bit to a plain computation.
- Comparisons, min, max, abs, `isfinite`, `isnan` act on values. min and max of equal values return the
  first argument. abs at value 0 leaves the derivatives unchanged.
- √ of a value 0: with all derivatives 0, the result is 0 with derivatives 0; with a nonzero derivative,
  an error.
- Division by a value 0 follows IEEE arithmetic (infinite or NaN); no error.

Every constant not exactly representable (mass ratios, coefficients, √2, 1/√2) is formed in NT.

### 3.2 Names and start map

§1. `reduce_name`, `in_wedge`, `start_state`.

### 3.3 Equations of motion

**Cartesian chart.** dq_i/dt = q̇_i, dq̇_i/dt = Σ_{j≠i} m_j (q_j − q_i) / r_ij³; w = t; 12 components.

**Levi-Civita chart of the pair (i, j), third body k.** Variables: z = (z₁, z₂) with
**r** = (z₁² − z₂², 2 z₁ z₂); z′; **R**; Ṙ; t. Nine components. w = τ with dt = |z|² dτ; ′ = d/dτ.
In complex notation:

    z″ = (χ/2) z + ½ |z|² z̄ f
    R′ = |z|² Ṙ,    (Ṙ)′ = |z|² (M/M_p) a_k,    t′ = |z|²

    f   = m_k [(q_k − q_j)/r_jk³ − (q_k − q_i)/r_ik³]
    a_k = m_i (q_i − q_k)/r_ik³ + m_j (q_j − q_k)/r_jk³
    q_k − q_i = R + (m_j/M_p) r,    q_k − q_j = R − (m_i/M_p) r
    m_pair χ = E_tot − ½ m_out |Ṙ|² + m_i m_k / r_ik + m_j m_k / r_jk

E_tot is computed from the Cartesian state on entering the chart, in NT with its derivative parts.

Conversion to the chart, with **r** = (r_x, r_y), |**r**| its length, and ṙ = q̇_j − q̇_i:
- if r_x ≥ 0: z₁ = √((|**r**| + r_x)/2), z₂ = r_y / (2 z₁);
- if r_x < 0: z₂ = ς √((|**r**| − r_x)/2) with ς = +1 if r_y ≥ 0 (including −0), else −1; z₁ = r_y / (2 z₂);
- z′ = ½ ṙ z̄ in complex notation: z₁′ = ½ (ṙ_x z₁ + ṙ_y z₂), z₂′ = ½ (ṙ_y z₁ − ṙ_x z₂);
- **R** and Ṙ from their definitions; t the current time.
(On the negative real axis the second branch is used, so no square root of a zero value with a nonzero
derivative occurs.)

Conversion back: **r** = z²; ṙ = 2 z′ / z̄ (components: ṙ_x = 2(z₁ z₁′ − z₂ z₂′)/|z|²,
ṙ_y = 2(z₁ z₂′ + z₂ z₁′)/|z|²; non-finite at z = 0); the centre of mass of the pair is −(m_k/M) **R**,
with velocity −(m_k/M) Ṙ; q_i, q_j, q_k and their velocities follow.

Monitor: 2|z′|² − χ|z|² − M_p (zero along solutions; equivalent to energy conservation).

**Chart selection** (`select_chart`). ρ_ij = r_ij / min(r_ik, r_jk). If the current chart is a pair with
ρ ≤ ρ_out, keep it. Otherwise take the pair with the smallest ρ (if two are equal, the first in the order
(1,2), (1,3), (2,3)); if its ρ < ρ_in the result is that pair's chart, else Cartesian. At most one pair
can have ρ < 1, so at most one can be below ρ_in. ρ_in = 0.1, ρ_out = 0.2.

In chart mode `rule` the selection is applied to the start state, and after every accepted step. On any
change, including directly from one pair's chart to another's, the integrator restarts in the new chart:
state converted, w = 0 in a Levi-Civita chart (w = t in the Cartesian chart), a new initial step, the
summation carry cleared, the rejection flag cleared, and the reusable evaluation discarded.

### 3.4 Integrator

**Method.** DOP853 (Hairer, Nørsett, Wanner, *Solving Ordinary Differential Equations I*, 2nd ed., and the
published Fortran `dop853.f`). The specification below was compared with the source from memory by two
reviewers and agreed, with the one deviation noted; it is to be compared with the source text when
written; the tests of §4.4 are what establish it.

One step of length h from (w, state), n components (12 or 9), stages K₁ … K₁₂:
new state = state + h Σ b_i K_i; e5 = Σ er_i K_i; e3 = Σ b_i K_i − bhh₁ K₁ − bhh₂ K₉ − bhh₃ K₁₂.

    sk_i = tol + tol · max(|state_i|, |new state_i|)
    err5 = Σ_i (e5_i / sk_i)²,    err3 = Σ_i (e3_i / sk_i)²
    D    = err5 + 0.01 · err3
    err  = 0 if D = 0, otherwise |h| · err5 / √(n D)

computed from values only, in BT, then converted to dbl. A non-finite err is treated as a rejection with
the largest reduction.

- With c_r = 1/0.333 (the source's constant) and e8 = err^{1/8} computed in dbl as three successive
  square roots:
  - accept if err ≤ 1; the next h is h / clamp(e8/0.9, 1/6, c_r); if the previous attempt was a
    rejection, the next h may not exceed h;
  - otherwise reject and retry with h / min(c_r, e8/0.9).
- After an accepted step one more evaluation, K₁₃, is made at the new state and reused as K₁ of the next
  step: 12 evaluations per accepted step, 11 per rejected attempt. With `reuse off` it is recomputed.
- Each leg starts with two evaluations: K₁ and the probe of the initial step.
- No maximum step, no stiffness detection, no stabilising term (the source's defaults are 0 for the last).
- Initial step (`initial_step`), all in dbl from values: with sk_i = tol + tol |state_i|,
  d₀ = Σ (state_i/sk_i)², d₁ = Σ (K₁_i/sk_i)²: h_a = 0.01 √(d₀/d₁), or 1e-6 if d₀ < 1e-10 or d₁ < 1e-10.
  With K′ the derivative at state + h_a K₁: d₂ = √(Σ ((K′_i − K₁_i)/sk_i)²) / h_a. With
  d_m = max(d₂, √d₁): h_b = (0.01/d_m)^{1/8} by three square roots, or max(1e-6, 1e-3 h_a) if
  d_m ≤ 1e-15. h = min(100 h_a, h_b).
- Failure, checked in this order at each attempt: `step too small` if h ≤ 10 ulp × max(|w|, the leg's
  initial step); `rejections` at the 50th consecutive rejection.
- Summation. In dbl: Kahan-compensated accumulation of every state component (values and derivative
  parts) and of w. In ddbl: plain.
- Step lengths of the main sequence are dbl values in every NT. So a derivative-carrying run takes
  exactly the steps of the plain run, and its derivative parts are the same step applied to the
  linearised equations; their accuracy is not controlled by err.

Deviations from the source: the guard of 50 rejections; nothing else.

**Coefficients.** From the published source. The published values have about 30 digits (28 for `er`).
Residuals of the order conditions on the copy in this repository, measured by a reviewer: 2.9e-29 for the
200 conditions of the main weights, 5.8e-29 for the row sums, 4.7e-28 for the order-5 weights, 2.5e-29
for the order-3 weights. Sufficient for tol ≥ 1e-25 (a reviewer measured an error of 2.4e-23 at
tol = 1e-25 on a Kepler orbit).

**Landing.** `land(integrator, t_land)` gives the state at a physical time inside the last accepted step.
The integrator keeps, for its last accepted step, the chart it was taken in, its starting w and state,
its K₁, and its h, also when a chart change followed that step.

1. If no step has been accepted, or t_land is outside [time at the step's start, time at its end]
   (values): failure `outside`.
2. If t_land equals the time at the step's start or end: return that state.
3. Cartesian step: ℓ = t_land − (value of the time at the step's start), in BT.
4. Levi-Civita step: ℓ ∈ (0, h) with t(ℓ) = t_land, where t(ℓ) is the value of the time component after
   one step of length ℓ from the kept start. Start from linear interpolation in the times of the two
   ends; iterate ℓ ← ℓ − (t(ℓ) − t_land)/|z|² with |z|² at the trial end, replaced by bisection of the
   bracket whenever that leaves the bracket or |z|² = 0; stop when |t(ℓ) − t_land| ≤ 16 ulp × max(1,
   |t_land|); after 60 trials: failure `landing`.
5. One step of length ℓ from the kept start with the kept K₁ gives the landed state (11 evaluations per
   trial, counted as landing evaluations). If its err exceeds 1: failure `landing error`. (Expected not to
   happen, since err grows with the step length; a reviewer saw none in 499,200 landings.)
6. Result: the Cartesian state in NT and the time in NT (value t(ℓ); in a derivative-carrying NT the
   time carries ∇t). ℓ is a BT value and never carries derivatives. It is the one step length that is not
   a dbl, and the step-too-small rule does not apply to it.
7. Nothing in the main sequence is changed by a landing.

### 3.5 Derivatives at fixed time, and stretch

A state produced in a derivative-carrying NT, at a step end or by `land`, has derivative parts at fixed
w, and its time has derivative parts ∇t: exactly zero until the first Levi-Civita leg; unchanged in every
bit during a Cartesian leg that follows one; varying inside a Levi-Civita leg.

**`fixed_time`.** Same values; each component's derivative parts become ∇y_c − ẏ_c ∇t, where
ẏ = (q̇₁, q̇₂, q̇₃, accelerations) are values from the Cartesian equations at that state. Derivatives of
any function of the state at fixed time are obtained by evaluating the function on this state.

**`stretch`.** Input: J, the 6 × 2 matrix of position derivative parts, and `size`, the largest side.
Let c_J be the largest absolute entry of J. If any entry is not finite: σ₁ = ∞, σ₂ and the direction are
"none". If c_J = 0: σ₁ = σ₂ = 0, direction "none". Otherwise with Ĵ = J / c_J:
g₁₁ = Σ Ĵ_i1², g₁₂ = Σ Ĵ_i1 Ĵ_i2, g₂₂ = Σ Ĵ_i2², δ = √(¼(g₁₁ − g₂₂)² + g₁₂²),

    σ₁ = (c_J / size) √(½(g₁₁ + g₂₂) + δ)
    σ₂ = (c_J / size) √(Σ_{i<j} (Ĵ_i1 Ĵ_j2 − Ĵ_j1 Ĵ_i2)²) / √(½(g₁₁ + g₂₂) + δ)

Direction of largest stretch: "none" if δ ≤ 16 ulp × (g₁₁ + g₂₂); otherwise, with λ = ½(g₁₁ + g₂₂) + δ,
the one of (g₁₂, λ − g₁₁) and (λ − g₂₂, g₁₂) with the larger Euclidean length, normalised to length 1,
with its first component positive, or if that is zero its second positive.

**`sideways`.** Each column of J minus its component along the 6-vector of velocities (plain Euclidean
inner product; for unequal masses this is a stated choice). If the velocities are all zero, J unchanged.
The result is the same whether J came from a state with or without the fixed-time correction.

### 3.6 Escape formulas

`escape_quantities(y, masses, k)`, with (i, j) the other two bodies in increasing order,
**r** = q_j − q_i, ṙ its velocity, **R** and Ṙ as in §1, R̂ = **R**/|**R**|:

    E_out  = ½ m_out |Ṙ|² − m_k M_p / |R|
    E_pair = ½ m_pair |ṙ|² − m_i m_j / |r|
    radial speed = R·Ṙ / |R|
    W      = −m_k m_pair (3 (r·R̂)² − |r|²) / (2 |R|³)

and, only when E_pair < 0 (otherwise "none"):

    r_max = m_i m_j / |E_pair|,    a_p = r_max / 2
    e⃗    = ((|ṙ|² − M_p/|r|) r − (r·ṙ) ṙ) / M_p
    ⟨W⟩   = −m_k m_pair a_p² (1 − 6 (e⃗·e⃗) + 15 (e⃗·R̂)²) / (4 |R|³)
    U_t   = m_k m_pair r_max² / |R|³,    ε = r_max / |R|
    E*    = E_out + ⟨W⟩,    Λ = E* / U_t

⟨W⟩ is the average of W over one period of the pair with **R** held fixed. No square root of e⃗·e⃗ is
taken. Facts (derived and checked by reviewers): the term of order |r|/|R|² vanishes; the term after W
is proportional to m_i − m_j and of size |r|³/|R|⁴; for m_i = m_j the remainder is of size |r|⁴/|R|⁵;
−0.625 ≤ ⟨W⟩/U_t ≤ 0.3125; hence E_out > 0 whenever Λ ≥ 1; Λ and ε are unchanged by the scaling
symmetry; for unequal pairs the average of the neglected term reaches about 0.03 U_t at ε = 0.1.

## 4. Tests

Each row: what is run; the truth and its source; the pass condition. **[consistency]** marks a truth
produced by the engine (rule 3). "256-bit" means computed in the test in `BigFloat`, with code written in
the test. Unless a row says otherwise: tol = 1e-12 in dbl and 1e-22 in ddbl.

**The bound Bnd.** For rows that integrate and compare positions:

    Bnd = (100 tol + 16 ulp) × (accepted steps) × Γ

as the Euclidean norm of the six position differences divided by the stated length. Γ is a literal
number given in the row. A reviewer's independent implementation gave error / Bnd between 1e-6 and 4e-3
on the Kepler, Lagrange and homothetic rows; so **these rows catch gross errors only** (a factor of
about 100 or more). The integrator's accuracy is established by §4.4, not by them. Because the step count
enters Bnd, the rows of §4.4 marked "steps" assert literal ranges for it.

**Reference starts.** REF = the lattice names (6, 20, −18), (6, 10, −4), (6, 30, −12), (6, 16, −24),
(6, 40, −30), (6, 50, −20), all in the wedge.

### 4.1 Numbers (all fast)
| # | what | truth | pass |
|---|---|---|---|
| 1 | each operation of §3.1, both operand orders, inputs small dyadic rationals (perfect squares for √), dbl and ddbl | derivatives worked in exact rational arithmetic in the test | +, −, ×: values and derivatives exact; ÷, √: value within 1 ulp relative; each derivative within 4 ulp × the sum of the absolute values of its terms |
| 2 | the conventions: √0 with zero and with nonzero derivatives; abs at 0; min and max of equal values; division by 0 | §3.1 | as specified; the error case raises |
| 3 | 2,000 expressions from a fixed seed, depth 6, of + − × ÷ √ on inputs in [½, 2]; `Dual{2,dbl}`, `Dual{2,ddbl}` | central differences in 256-bit of the plain expression, step 1e-30 | each derivative within 1e-12 (dbl) or 1e-28 (ddbl) × the sum of the absolute values of its terms, that sum computed in 256-bit by the test |
| 4 | values in a `Dual` computation of the same 2,000 expressions | the plain computation **[consistency]** | identical in every bit |
| 5 | source search | — | no `muladd`, `@fastmath`, `@simd`, `Complex`, `im` |
| 6 | (slow) the fast suite twice, in separate processes | — **[consistency]** | the two results files identical in every byte |

### 4.2 Names and start map (all fast)
| # | what | truth | pass |
|---|---|---|---|
| 1 | reduction of (L, a, b), (L+1, 2a, 2b), (L+3, 8a, 8b); of names with a = 0, with b = 0, and (5, 0, 0) | definition | the same reduced name; (5, 0, 0) → (0, 0, 0); states identical in every bit **[consistency]** |
| 2 | integer limits | — | (30, 2²⁹, −1) accepted; L = 31 refused; L = −1 refused; a = 2⁶² raises |
| 3 | explicit names | — | hexadecimal write then read returns the same bits |
| 4 | `in_wedge` at every lattice point of level 6 | θ and ρ_d computed in 256-bit from (a, b) by the test | identical decisions |
| 5 | number of wedge points | counts from two independent enumerations by a reviewer | exactly 2,110 at level 6, 34,181 at level 8, 136,991 at level 9 |
| 6 | \|**s**\| − 1 at every level-6 wedge point; dbl, ddbl | 0 | ≤ 4 ulp |
| 7 | the shape of the start state, computed by a forward map written in the test; EQ, UN; dbl, ddbl; every level-6 wedge point | **s** | ≤ 16 ulp × cond |
| 8 | H + 1; centre of mass; velocities; same cases | 0 | ≤ 16 ulp × cond; ≤ 8 ulp × largest \|q\|; exactly 0. (Measured by a reviewer in dbl at level 9: worst 3.1 ulp × cond) |
| 9 | ordering r₂₃ < r₁₃ < r₁₂ and positive signed area of 1 → 2 → 3; EQ; every level-6 wedge point | §1 | holds everywhere |
| 10 | start state in ddbl; EQ, UN; REF and (9, 256, −443) | §1 evaluated in 256-bit by the test | ≤ 64 ulp × cond, relative to the largest \|q\| |
| 11 | lattice path against explicit path for REF; EQ; dbl | each other **[consistency]** | ≤ 16 ulp × cond |
| 12 | mirror: start of (L, a, −b) against the formula of §1; EQ and (1, 1, 3.5); REF; dbl | §1 | ≤ 8 ulp × largest \|q\| |
| 13 | rotation by ±120°: explicit names of the rotated REF points; EQ; dbl | the side lengths of the original, permuted as in §1 | ≤ 16 ulp × cond |
| 14 | derivative parts of the start state; `Dual{2,dbl}`; EQ, UN; REF | central differences of the ddbl explicit-name start map at u ± 1e-10, v ± 1e-10, divided by the actual differences of the rounded arguments | Frobenius norm of the difference ≤ 1e-9 × Frobenius norm of the derivative |
| 15 | the centre (0, 0, 0); EQ; dbl | equilateral with side 3 | 1e-14 |
| 16 | inputs outside the disk and on the rim | — | error |

### 4.3 Equations
| # | tier | what | truth | pass |
|---|---|---|---|---|
| 1 | fast | Cartesian → chart → Cartesian with no step; 3 pairs × 2 orders × 16 directions of **r** (every 22.5°, so the negative real axis is included, with r_y = +0 and −0); EQ, UN; dbl, ddbl | identity **[consistency]** | positions ≤ 8 ulp × largest \|q\|; velocities ≤ 8 ulp × largest \|q̇\| |
| 2 | fast | the same conversion in `Dual{2,dbl}` with **r** on the negative real axis and seeds moving it off the axis | central differences of the ddbl conversion | derivative parts of z within 1e-9 relative (Frobenius) |
| 3 | fast | `select_chart` on constructed positions: ρ = 0.09 and 0.11 with no current chart; ρ = 0.19 and 0.21 with that pair current; current pair at ρ = 0.3 and another at 0.05 | §3.3 | the pair; Cartesian; kept; left; the other pair |
| 4 | fast | two-body motion in a forced chart, masses (1, 1, 0) and (1, 3.5, 0), body 3 at **R** = (50 a_p, 0) at rest and not compared; eccentricities 0, 0.5, 0.99 starting at apocentre and the radial case starting at rest at separation 2 a_p (it passes through collision); 8 directions; positions of bodies 1, 2 landed at 0.37, 1.0, 2.6 periods; dbl, ddbl. (With m_k = 0 the coupling terms vanish: this row tests the chart's Kepler part and the time, nothing else) | Kepler's equation solved in 256-bit by the test | ≤ Bnd relative to a_p, Γ = 1 + 6π × (elapsed periods). (That is the growth of a position error for a circular orbit; it serves here as a scale, and suffices because with m_k = 0 the chart's equations are linear.) |
| 5 | fast | Lagrange circular solution with side D = Σ m_i m_j (so H = −1), ω² = M/D³; EQ, UN; chart mode `cartesian`, and `forced` for each of the 3 pairs in both orders; landed at ¼, ½, 1 period; dbl, ddbl | closed form: rigid rotation | ≤ Bnd relative to D, Γ = e^{κ t} with κ = ω/√2 for EQ and 0.6757 ω for UN (roots of λ⁴ + ω²λ² + (27/4)(Σ m_i m_j / M²) ω⁴ = 0) |
| 6 | slow | Lagrange circular solution with ST and side D = 1 (linearly stable), `cartesian` and `forced (2, 3)`; landed at 1, 5, 10 periods; dbl | closed form | ≤ Bnd relative to D, Γ = 1 + 3 ω t |
| 7 | fast | homothetic collapse, EQ, chart mode `rule` (which stays Cartesian): from the centre (each body at √3 from the origin; radial Kepler motion with attracting mass 1/√3; collision at 3.33216) and from the collinear configuration with bodies 1, 2 at ±2.5 and body 3 at the origin (attracting mass 5/4; collision at 3.92699); landed at 0.5 and 0.9 of the collision time; dbl, ddbl | the cycloid solution in 256-bit (distance ratio 0.3513572 at 0.9) | distance from the origin ≤ Bnd relative to the initial distance, Γ = 100; the three sides equal, or the three bodies collinear with equal spacing, to 1e-12 (dbl) and 1e-27 (ddbl) relative |
| 8 | slow | chart mode `forced` for each pair against `cartesian`: the figure-eight starting values (as a state, not as a periodic orbit) for 6.3 time units; REF for 3 time units; EQ, UN; dbl, ddbl | each other **[consistency]** | gap ≤ 2 Bnd relative to the largest side at t = 0, Γ = 1e3 |
| 9 | slow | chart mode `rule` against `cartesian` in ddbl at tol 1e-22; REF to t = 10; EQ, UN. Required of the cases: at least 6 of the 12 make at least 2 chart changes (else the row fails and REF is revised) | each other **[consistency]**: two formulations, sharing the integrator and the force law only | gap ≤ 2 Bnd, Γ = 1e3 |
| 10 | slow | chart mode `rule` in ddbl at tol 1e-22 against `Vern9` from `OrdinaryDiffEq` in ddbl with tolerances 1e-20, the force law typed again in the test; REF to t = 10; EQ, UN | the package integrator | gap ≤ Bnd + 1e-17 × Γ, Γ = 1e3 |
| 11 | slow | chart mode `rule` with thresholds (0.05, 0.1) and (0.3, 0.6) against (0.1, 0.2); REF to t = 10; EQ; dbl | each other **[consistency]** | gap ≤ 2 Bnd, Γ = 1e3 |
| 12 | slow | the six relabellings of the bodies applied to the start state; REF to t = 10; EQ; dbl | the unrelabelled run, relabelled **[consistency]**: different pairs, charts and rounding | gap ≤ 2 Bnd, Γ = 1e3 |
| 13 | slow | the start state rotated by 1 radian; REF to t = 10; EQ; dbl | the unrotated run, rotated **[consistency]** | gap ≤ 2 Bnd, Γ = 1e3 |
| 14 | fast | scaling: REF states and their images under q → 7.3 q, run to t = 3 and 7.3^{3/2} × 3; EQ, UN; dbl | each other **[consistency]** | gap ≤ Bnd(first run) + Bnd(second run), Γ = 1e3, relative to each run's largest initial side |
| 15 | slow | time reversal: REF to t = 10, velocities negated, 10 more; EQ; dbl | the start state **[consistency]** | ≤ 2 Bnd with the steps of both halves, Γ = 1e6 (the growth of the forward half times that of the return) |
| 16 | fast | energy over a run: REF to t = 10, mode `rule`; EQ, UN; dbl, ddbl | H at the start | \|ΔH\| ≤ 10 tol × (accepted steps) × (largest K_kin + U_pot met) |
| 17 | fast | the monitor at the first accepted step of the second Levi-Civita leg; REF, UN, tol 1e-8; dbl | 0 | ≤ 1e-6 × M_p. (A stale E_tot would leave the first leg's energy error, of order tol × steps, in the monitor; with E_tot recomputed it is of order tol.) And \|E_tot − H(state at entry)\| = 0, H computed by the test's own sum in the same order |
| 18 | fast | restart at a chart change (white box): after a change, w = 0 or t, the carry is zero, the rejection flag is clear, and the next step makes 2 evaluations before its stages | §3.3 | as specified |
| 19 | slow | a 256-bit run that replays the step lengths of a ddbl run (`run_steps!`), tol 1e-22, REF to t = 5; EQ, UN | each other **[consistency]**: checks the arithmetic package and that constants are formed in NT | gap ≤ 1e3 ulp(ddbl) × (accepted steps) × Γ, Γ = 1e3 |
| 20 | slow | integration near the domain's edges: (9, 400, −1), (9, 255, −441), (9, 361, −20) (next to θ = 0, next to θ = −60°, next to the rim); EQ; dbl; to t = 5 | H at the start | no failure; \|ΔH\| within the bound of row 16 |

### 4.4 Integrator (fast unless marked)
| # | what | truth | pass |
|---|---|---|---|
| 1 | Σ b_i Φ_i = 1/γ for all 200 rooted trees of order ≤ 8; 256-bit | 0 | residual ≤ 1e-26 |
| 2 | c_i against Σ_j a_ij; 256-bit | 0 | ≤ 1e-27 |
| 3 | the weights b − er against the conditions through order 5, and bhh against those through order 3; 256-bit | 0 | ≤ 1e-25 |
| 4 | the same weights against the next order | not satisfied | b − er violates an order-6 condition by more than 1e-4; bhh an order-4 condition by more than 1e-3. (Measured by a reviewer: 4.5e-4, 2.5e-2) |
| 5 | fixed steps (`run_steps!`): Kepler eccentricity 0.5 from pericentre, one period, 200, 400, 800, 1,600, 3,200 equal steps; ddbl; Cartesian | Kepler's equation in 256-bit | least-squares order in [7.7, 8.2]. (A reviewer measured successive orders 7.81, 7.92, 7.96. The first version of this document had [7.5, 8.5]; narrowed now that the step counts are fixed.) |
| 6 | `error_norm` on a two-component example with all inputs given | the formula of §3.4 worked by hand in the test | relative 1e-14 |
| 7 | `next_step` on err = 1e-30; 1e30; exactly 1; 0; NaN; err = 0.5 after a rejection; err = 2 | §3.4, worked by hand (including the factor 0.9 and the eighth root) | next h = 6 h; h / c_r; accepted with h / (1/0.9); accepted with 6 h; rejected with h / c_r; accepted with min(h, …); rejected with h / (2^{1/8}/0.9), to 2 ulp |
| 8 | e8 | three square roots in dbl; and that it differs from `err^0.125` for at least one of 1,000 inputs | identical bits to the former |
| 9 | `initial_step` on y′ = −y, y = 1; on a two-body state; and on states that trigger each fallback (d₀ < 1e-10; d_m ≤ 1e-15; 100 h_a smaller than h_b) | §3.4 worked by hand in the test | relative 1e-14 |
| 10 | `step too small`: a right-hand side with a singularity approached in finite time | — | failure exactly when h ≤ 10 ulp × max(\|w\|, initial step), including just after a chart restart where w = 0 |
| 11 | `rejections`: a right-hand side returning NaN; ddbl | — | no failure after 49 rejections; failure at the 50th |
| 12 | steps: accepted and rejected counts and evaluations on Kepler eccentricity 0.5, 3 periods, tol 1e-12, dbl | literal ranges fixed when the test is first run and reviewed (expected about 90 accepted per period) | evaluations = 2 + 12 × accepted + 11 × rejected, exactly; accepted within the literal range |
| 13 | `reuse on` against `reuse off`, through chart changes, rejections and landings; REF to t = 10 | each other **[consistency]** | all step-end states identical in every bit |
| 14 | compensated summation: w after 1e5 pseudo-random step lengths in [0.5e-3, 1.5e-3] | their sum in 256-bit | within 1 ulp × w; and with compensation switched off in the test the error exceeds 4 ulp × w. (Measured by a reviewer: 0.04 and 18–24) |
| 15 | adaptive runs, Kepler eccentricity 0.5 from apocentre, 3 periods, Cartesian; tol = 1e-8 … 1e-13 (dbl), 1e-16 … 1e-25 (ddbl) | Kepler's equation in 256-bit | error ≤ Bnd (relative to a_p, Γ = 1 + 6π × 3) at every tol; least-squares slope of log error against log tol in [0.8, 1.25]; error(tol) ≤ error(100 tol) / 30 for every pair two decades apart |
| 16 | landing leaves the main sequence unchanged: a run with landings at 1,000 times against one with none | each other **[consistency]** | all step-end states and counters (except landing evaluations) identical |
| 17 | landing accuracy: the Kepler cases of 4.3 row 4, Cartesian and forced chart, plus a time 1e-6 of a period before the radial collision (forced chart) | Kepler's equation in 256-bit | positions ≤ Bnd relative to a_p; \|time − t_land\| ≤ 16 ulp × max(1, \|t_land\|) |
| 18 | landing cases: t_land at the step's start; at its end; outside; before any step; immediately after a chart change (the kept step is in the old chart) | §3.4 | the kept states to 0 ulp; `outside`; `outside`; the same state as landing before the change was applied (run twice, identical bits) |
| 19 | a derivative-carrying run against the plain run; REF to t = 10; `Dual{2,dbl}` | each other **[consistency]** | all values identical in every bit; counters equal |
| 20 | (slow) ladder: tol 1e-19, 1e-22, 1e-25, REF, EQ and UN, states landed at t = 2.5, 5, 10; ddbl | — **[consistency]**: detects a stall | each gap at most 1/100 of the previous; \|ΔH\| at 1e-25 within the bound of 4.3 row 16 |

### 4.5 Fixed-time derivatives and stretch
| # | tier | what | truth | pass |
|---|---|---|---|---|
| 1 | slow | J from `fixed_time` of a landed state, `Dual{2,ddbl}`, seeds from the start map; REF, EQ; landed (a) before any chart leg, (b) at half of the τ-span of the first Levi-Civita leg, (c) in the Cartesian leg after it | central differences of plain ddbl runs at tol 1e-22 from explicit names at u ± 1e-10 and v ± 1e-10, landed at the same time, divided by the actual differences of the arguments **[consistency]**: engine runs, but independent of all derivative code | Frobenius norm of the difference ≤ 1e-5 × that of J; cases with σ₁ ≤ 1e4 (asserted from the truth) |
| 2 | slow | the same at (b) with `fixed_time` not applied | same | must differ by more than 1e-2 (a reviewer measured 0.07 to 0.9 at half of a leg). Shows row 1 sees the correction |
| 3 | slow | the same as row 1 in `Dual{2,dbl}` | the ddbl J of row 1 **[consistency]** | ≤ max(1e-6, 1e-9 σ₁) relative, Frobenius |
| 4 | slow | seeds that change the energy: the start state scaled by (1 + p₁) and sheared by p₂ (q_i → q_i + p₂ (q_i,y, 0), which keeps the centre of mass), `Dual{2,ddbl}`; REF, UN; landed in a Cartesian leg after a Levi-Civita leg | central differences of plain ddbl runs in p₁, p₂ **[consistency]** | as row 1. (Tests the derivative parts of E_tot through a chart, which start-map seeds cannot, since they leave H unchanged) |
| 5 | fast | ∇t: exactly zero at every step end before the first Levi-Civita leg; identical in every bit at all step ends of one Cartesian leg after it; REF; `Dual{2,dbl}` | §3.5 | as stated |
| 6 | fast | ∇H, ∇(angular momentum), ∇(centre of mass) from the derivative parts with start-map seeds; and the symplectic form of the two derivative columns, with momenta m_i q̇_i | 0 **[consistency]**: checks derivative propagation; blind to the fixed-time correction | each ≤ 100 tol × (accepted steps) × the sum of the absolute values of its terms |
| 7 | fast | `stretch` on J = Q · diag(σ₁, σ₂) · rotation(α), Q a fixed orthonormal 6 × 2 matrix; ratios σ₁/σ₂ = 2, 2e4, 1e8, 1e12; α = 0°, 30°, 90°, 120°, 150° (so g₁₂ takes both signs, and the direction's first component is 0 at 90°) | the constructing values | σ₁ relative 1e-12; σ₂ relative ≤ 8 ulp × ratio + 1e-12 (a reviewer measured at most 1.5 ulp × ratio); direction within 1e-10 with the sign convention of §3.5 |
| 8 | fast | ratio exactly 1; ratio 1 + 1e-6 | — | direction "none"; direction defined and correct to 1e-6 |
| 9 | fast | entries of size 1e200; all zero; an infinite entry; a NaN entry | — | finite and correct to 1e-12; σ₁ = σ₂ = 0 with "none"; σ₁ = ∞; σ₁ = ∞; no error raised |
| 10 | fast | `sideways` | definitions | each projected column orthogonal to the velocities to 1e-12; its σ₁ ≤ the unprojected σ₁; unchanged when velocities are zero; the same from a J with and without the fixed-time correction to 1e-10 relative; and not the same if accelerations are used in place of velocities (on a state where they are not parallel) |

### 4.6 Escape formulas
| # | tier | what | truth | pass |
|---|---|---|---|---|
| 1 | fast | one hand-worked configuration (given in the test with all positions and velocities), k = 1, 2, 3; EQ, UN; dbl, ddbl | every quantity of §3.6 worked by hand in 256-bit in the test | relative 1e-13 (dbl), 1e-28 (ddbl) |
| 2 | fast | the identity E_out + E_pair + (exact interaction of k with i and j + m_k M_p/\|**R**\|) = H on 100 random states from a fixed seed; EQ, UN; dbl | H from the test's own sum | ≤ 16 ulp × (K_kin + U_pot) |
| 3 | fast | a_p, e⃗·e⃗, e⃗·R̂ of a pair constructed from chosen semi-axis, eccentricity (0, 0.3, 0.9), orientation and anomaly; EQ, UN; dbl | the chosen values | 1e-12 |
| 4 | fast | ⟨W⟩ at eccentricities 0, 0.3, 0.6, 0.9, 0.99 and 16 directions of **R**; EQ, UN; dbl | quadrature in 256-bit of W over the pair's orbit in the eccentric anomaly (weight 1 − e cos), **R** fixed | ≤ 1e-10 U_t |
| 5 | fast | W: \|**r**\| = 1 fixed, angle γ between **r** and **R** fixed at 0°, 20°, 60°, \|**R**\| = 10, 20, 40, 80, 160; EQ, UN; ddbl | exact interaction of k with i and j, minus −m_k M_p/\|**R**\|, in 256-bit | fitted exponent of the remainder in \|**R**\|: −5 ± 0.2 for EQ, −4 ± 0.2 for UN (pair (2, 3.5)), at each γ |
| 6 | fast | ⟨W⟩/U_t over 10,000 random bound pairs and directions, fixed seed; EQ, UN; dbl | [−0.625, 0.3125] | never outside by more than 1e-12 |
| 7 | fast | three constructed states, in each a different body at distance 50 moving outward at speed 2 from a circular pair of separation 1; EQ, UN; dbl | the constructed body | for that k: E_out > 0, radial speed > 0, E_pair < 0, pair = the other two; for the other two k: E_pair > 0 and the quantities that need a bound pair are "none" |
| 8 | fast | Λ, ε before and after scaling by 7.3; EQ, UN; dbl | invariance | 1e-12 relative |
| 9 | slow | EQ; a pair with a_p = 1, e⃗·e⃗ = 0.36, and body k at \|**R**\| = 20 moving radially outward at speed 0.6; e⃗ at 0°, 45°, 90° to **R**; two phases of the pair; 15 time units; ddbl | — **[consistency]** | (largest − smallest E*) ≤ 0.08 U_t(start); (largest − smallest (E_out + W)) ≥ 0.2 U_t(start). (A reviewer measured at most 0.047 and at least 0.38 for these cases) |
| 10 | slow | ∇E* from `escape_quantities` on the `fixed_time` state, `Dual{2,ddbl}`, landed at half of a Levi-Civita leg in which the pair is bound; REF, EQ | central differences of plain ddbl runs landed at that time **[consistency]** | relative 1e-5 |

## 5. Order of work

1. Numbers (§3.1; §4.1).
2. Names and start map (§3.2; §4.2).
3a. Integrator on the Cartesian chart: `rk_step`, `error_norm`, `next_step`, `initial_step`, the stepping
    loop, `run_steps!`, landing in the Cartesian chart (§3.4; §4.4 rows 1–12, 14, 15, and the Cartesian
    cases of 16–18; §4.3 rows 5 and 7 in `cartesian` mode, 14, 16).
3b. Levi-Civita chart, chart selection, landing in a chart, `fixed_time` (§3.3, §3.4, the first part of
    §3.5; the rest of §4.3 and §4.4; §4.5 rows 1–6).
4. Stretch and escape formulas (§3.5, §3.6; §4.5 rows 7–10; §4.6).

At each step: fast tests pass, slow tests pass, results files are kept, Steve reviews before the next
step. No step's tests need anything from a later step.

Budget. Fast: dominated by compiling the engine for dbl, ddbl, `Dual{2,dbl}`, `Dual{2,ddbl}`; to be
measured at step 3a; if it exceeds 2 minutes, rows move to slow, recorded here. Slow, estimated from
about 0.1 s per 10 time units in ddbl and about 50 times that at 256-bit: 4.3 rows 8–13 and 15 about 12
REF cases × a few runs to t ≤ 10 each, under 5 minutes together; row 19, 12 cases to t = 5 at 256-bit,
about 5 minutes; 4.4 row 20, 36 runs, about 2 minutes; 4.5 rows 1–4, 18 cases × 5 runs, about 5 minutes;
`Vern9` compile and runs about 5 minutes. About 25 minutes in all.

## 6. What Part I does not contain

Part II (draft): verdict rules and thresholds; "definite" and its error model; the time to report; legs;
the per-start kernel and its stops; the record; the runner; comparison of precision levels; calibration,
including validation of derivatives at large stretch; the first map. The second review's objections to
those parts (audit R§II, R§III, R§IV, R§VII, R§VIII) are open.

## 7. Decisions for Steve

1. The directory `escape-engine/`, the layout of §2, fast and slow tests, and results files.
2. DOP853 with a switching Levi-Civita chart as the first implementation. It is the only combination
   measured so far and has not been compared with alternatives.
3. No dense output: the state is used at step ends, and `land` gives it at a prescribed time.
4. Coefficients as published (about 30 digits), so tol ≥ 1e-25.
5. `Vern9` from a package in one slow test as an outside check.
6. The bound Bnd as the form of integration tolerances, with the stated understanding that such rows
   catch gross errors only.

## 8. Inherited or provisional choices in Part I

| choice | origin | status |
|---|---|---|
| the Lambert disk about the equilateral shape; H = −1 | the problem as posed; earlier code | fixed |
| chart thresholds 0.1 / 0.2 | earlier JS | unmeasured; a parameter; 4.3 row 11 checks answers do not depend on it |
| equal absolute and relative tolerance on every component, including the chart's time | earlier JS; the method's usual use | unmeasured |
| one pair regularized; nothing for triple approaches | earlier JS | accepted; cost near the centre is Part II |
| E_tot recomputed on entering a chart | earlier JS | accepted; 4.3 rows 16, 17 |
| size = largest side | this work | accepted |
| dbl step lengths in ddbl; landing length in BT | experimental code; audit P3 | accepted |
| 50 consecutive rejections as a failure | this work | a guard, not in the source |
| 10 ulp in the step-too-small rule, with the leg's initial step as floor | the source; audit R§IX | accepted |
| compensated summation in dbl only | audit A§F | accepted |
| first pair in the order (1,2), (1,3), (2,3) on equal ρ | this work | cannot affect a result (equal smallest ρ implies ρ = 1) |
| plain inner product in `sideways` | this work | a stated choice for unequal masses |
| L ≤ 30 | 64-bit integers | accepted |
| mass sets UN and ST for tests | this work | arbitrary; ST chosen linearly stable |
| the landing stop 16 ulp and the cap of 60 trials | this work | first values |
| the direction threshold 16 ulp × (g₁₁ + g₂₂) | audit P5 | first value |
| tol 1e-12 and 1e-22 as test defaults; Γ = 1e3 and 1e6 for REF; the 100 and 16 in Bnd; every tolerance in §4 | this work | first values (rule 4) |

## 9. What was done with the reviews

**Third review, every item** (audit P1–P44):

| item | where |
|---|---|
| P1, P42 | §4 "The bound Bnd"; literal tol, Γ, norm and length in every row that uses it; 4.4 row 12 |
| P2 | 4.2 row 13 |
| P3 | §3.4 landing, step 6; 4.4 row 17 |
| P4 | §3.3 chart selection; 4.3 rows 3, 17 |
| P5 | §3.5; 4.5 row 8 |
| P6 | 4.1 rows 1, 3 |
| P7 | 4.2 row 14; 4.5 rows 1, 4 |
| P8, P40 | 4.3 row 4; §2 (m_k = 0) |
| P9 | 4.4 row 20 |
| P10 | 4.4 row 15 |
| P11, P38 | §3.4 landing, steps 1–7; 4.4 rows 16–18 |
| P12 | §2 interface table; §3.4 (failure order, summation, e5 and e3, data format in §2); 4.5 row 4 in place of a 12-direction row |
| P13 | this section |
| P14 | [consistency] labels throughout §4 |
| P15 | 4.3 rows 9, 10 |
| P16 | 4.3 row 19 |
| P17 | 4.4 row 6; 4.6 rows 1, 2, 7; 4.4 row 12; 4.5 row 5; 4.3 rows 17, 18; 4.5 row 4; 4.1 row 5; 4.4 row 14; 4.5 row 9; 4.2 rows 1, 16. Not added: a direct test of compensated summation of the state components (only w is tested, 4.4 row 14); a row for a direct chart-to-chart switch (specified in §3.3 and exercised only if REF runs produce one) |
| P18 | §5 steps 3a, 3b |
| P19 | 4.6 row 4; §5 budget |
| P20 | §1 names; 4.2 rows 1, 2, 15, 16; the rim point is no longer a start-map test (4.3 row 7 builds that configuration directly) |
| P21 | §1 notation table |
| P22 | §3.1; §3.6 (e⃗·e⃗) |
| P23 | §3.3 conversion; 4.3 row 2 |
| P24 | §3.5 `stretch` |
| P25 | 4.3 rows 5, 6 |
| P26 | 4.6 row 5 |
| P27 | 4.5 row 7 |
| P28 | 4.4 rows 8, 14 |
| P29, P30 | §3.4 |
| P31 | §3.4; 4.4 rows 11, 12; 4.3 row 18 |
| P32 | §3.1; 4.1 row 4 |
| P33 | 4.5 row 2 |
| P34 | 4.4 rows 4, 5 |
| P35 | 4.6 row 9 |
| P36 | 4.2 row 5 |
| P37 | 4.3 row 7 |
| P39 | 4.3 rows 14, 15 |
| P41 | cond in §1; 4.2 rows 7, 8 |
| P43, P44 | the head of this document; the audit record's third-review section |

**Earlier items in Part I's scope.**
Taken: audit A§B2 (unequal masses: marked per row; rows that hold only for EQ are EQ only); A§B3
(4.3 rows 4–8); A§B4 (4.4 rows 1–5); A§B5 (4.4 row 17; 4.5 rows 1, 2, 6, including the symplectic form);
A§B6 (4.2 rows 1–5; 4.3 row 20; 4.6 row 7); A§B7 (§3.1; 4.1); A§B9 (4.3 rows 7, 14); A§C7 (rule 6);
A§A4 in so far as it concerns states and not verdicts (4.3 rows 9–13, 15); A§D2, D4, D5, D6 (§1; §3.5;
§3.6); A§E8 (coefficients from the source; no expected value from experimental code is a pass condition:
the numbers quoted as "measured by a reviewer" are context, and each pass condition stands without
them); A§E9 (§1); A§F (§3.4), except the next item. R§V, R§IX, R§XI as in the first version.
Declined: coefficients to 40 digits (A§F): not needed for tol ≥ 1e-25; decision 4.
Deferred to Part II: a proved escape criterion (A§A4); validation of derivatives at large stretch
(A§A5; Part I's rows are limited to σ₁ ≤ 1e4); the size of the point-mass energy's error at weak
hierarchy (C9).
