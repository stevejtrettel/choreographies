# Escape engine: plan for a clean implementation

Version 2, 2026-11-23 (Pacific). Status: **Part II draft. Not final, not for building.**

- **The foundation (numbers, names, start map, equations, integrator, landing, stretch, escape formulas)
  has moved to `docs/plans/escape-engine-part1.md`, which supersedes §2 and §3.1–3.6 below and the
  corresponding tests.**
- What remains authoritative here only as a draft: the verdict rules, "definite" (§4), the time to report,
  the kernel and record (§3.7), the runner (§3.8), comparison of precision levels (§3.9), the experiments
  (§7) and their order.
- A second review found serious open problems in exactly those parts; they are listed in
  `docs/plans/escape-engine-audit.md` under "Second review" (sections I to VIII) and are **not yet
  answered**. In particular §12 below ("every item is accepted") is not accurate.
- Part II is to be finalized after Part I exists and a calibration with a held-out sample has been run.

Version 1 and the audit of it are summarised in `docs/plans/escape-engine-audit.md` (cited as A§x for its
items). Evidence is in `docs/plans/escape-structures.md` (the findings log, cited as F§n) and `output/`.
§12 lists how each audit item was handled.

## 0. Rules for this work

1. **Clean room.** The engine lives in its own directory and imports nothing from `slop/`, `src/` or any
   earlier script. Earlier code may be read as evidence. A comparison with earlier code or its outputs may
   be run and reported; it is never a pass condition and never a gate.
2. **Specified before written.** Every component has a mathematical specification here. Code is written
   from the specification, then may be compared with earlier code as a labelled comparison.
3. **Tested against things we can know**: closed forms, conservation laws, symmetries, convergence, and
   methods that share as little as possible with the code under test. Every test has a pass condition
   with a number that could fail. A component is not used by the next until its tests pass.
4. **A definite answer is never wrong; "uncertain" is always allowed; "uncertain" must not swallow
   everything.** Every threshold is judged on two measured numbers: wrong definite answers (must be zero)
   and the share uncertain.
5. **Nothing inherited silently.** Every parameter that came from earlier code is in the table of §10 with
   its status.
6. **A tolerance that fails is examined, not loosened.** The tolerances in the test tables are first
   values. If a test misses one, the cause is found and the change of tolerance is recorded with its
   reason.
7. **Order:** this plan → independent review → Steve's review → code, one component at a time, with a
   pilot before every experiment (time by outcome on a few hundred starts; confirm each run stops once its
   verdict is fixed; Steve reviews).

## 1. Problem and goal

Planar three-body problem, G = 1, masses (1, 1, 1). A *start* is a triangle at rest with total energy −1;
its shape is a point of the shape sphere. For each start: which body, if any, escapes for good, and when.

Goal: a trustworthy, zoomable picture of the structured sets of that map over one 60° wedge of the Lambert
equal-area disk, with deeper windows at chosen places.

The engine's job: given a start, produce a record from which the answer, its certainty and the local scale
of structure can be read; and do this for millions of starts reliably.

Out of scope: other mass ratios in production (the code keeps masses general and **the tests use unequal
masses as well as equal**, A§B2), rendering, the refinement engine (only the experiment that will choose
its rule), and precision beyond double-double.

## 2. Definitions

**Notation.** Bodies are numbered 1, 2, 3 everywhere, in code, records and text. Vectors are bold or
written as complex numbers; |·| is always written for a length. U is the potential; the tidal unit is U_t.

**State.** y = (q₁, q₂, q₃, v₁, v₂, v₃) ∈ ℝ¹², centre of mass at rest at the origin.
U = Σ_{i<j} m_i m_j / r_ij, K = ½ Σ m_i |v_i|², H = K − U.

**Disk and start map.** A disk point (u, v), ρ² = u² + v² < 2, gives the unit vector
s = (u f, v f, 1 − ρ²/2), f = √(1 − ρ²/4): the inverse Lambert azimuthal equal-area projection about the
equilateral shape s = (0, 0, 1). With Z₁ = √μ₁ (q₁ − q₂), Z₂ = √μ₂ (q₃ − c₁₂) as complex numbers
(c₁₂ the centre of mass of bodies 1, 2; μ₁ = m₁m₂/(m₁+m₂), μ₂ = m₃(m₁+m₂)/M), the shape of a
configuration is s = w/|w|, w = (½(|Z₁|² − |Z₂|²), Re(Z₁ Z̄₂), Im(Z₁ Z̄₂)). The start map inverts this
with Z₁ real and positive and |Z₁|² + |Z₂|² = 1:

    Z₁ = √(½(1 + s₁)),   Z₂ = ½ (s₂ − i s₃) / Z₁,

places the centre of mass at the origin, and multiplies all positions by λ = U(q), so that the triangle
at rest has H = −1. Velocities are zero. The only singular point is s₁ = −1 (collision of bodies 1 and 2),
which lies on the rim.

**The wedge.** −60° < θ < 0° in the disk, i.e. v < 0 and v > −√3 u, with 0 < ρ² < 2. Its edges are
isosceles shapes (θ = 0: r₁₃ = r₂₃). The centre is the equilateral shape, the rim the collinear shapes.

**Name of a start.** Two forms.
- *Lattice:* integers (L, a, b) with a or b odd, meaning (u, v) = √2 · (a, b) / 2^L. Stored reduced; any
  input is reduced first. In the wedge: a > 0, b < 0, 3a² > b², a² + b² < 4^L. The row b = 0 is not run.
  Arithmetic on names is checked 64-bit integer arithmetic, which limits L to 30.
- *Explicit:* a pair of doubles (u, v), written in hexadecimal so the name is exact. Used for experiments
  off the lattice (lines, rotated copies). The point is the pair of doubles themselves.

**Computing the state from a name.** For a lattice name, with n = (a² + b²)/4^L (exact in the integers):
s₃ = 1 − n, s₁ = (a/2^L) √(2 − n), s₂ = (b/2^L) √(2 − n), each evaluated in the working number type, so
two types differ only by their own rounding. Double's rounding of the start is part of double's error
(agreed, F§3.1). The derivative seeds are with respect to u and v: ∂u/∂u = 1, ∂v/∂v = 1.

**Symmetries.** For m₁ = m₂: the start (u, −v) is the start (u, v) with

    q₁′ = −conj(q₂),  q₂′ = −conj(q₁),  q₃′ = −conj(q₃),

a reflection of the plane together with the exchange of labels 1 and 2. In exact arithmetic the two orbits
then agree in: stop reason; escaping body under 1 ↔ 2; all times; Λ, E*, U_t, ε, |R|; the stretch values;
∂/∂u of any reported quantity. They differ in sign in ∂/∂v of any reported quantity and in the direction
of largest stretch (mirrored). In floating point the two runs are different computations, and their
results differ by about rounding × stretch. For equal masses, rotating the disk by +120° is the relabelling
(1, 2, 3) ← (3, 1, 2), and by −120° the relabelling (1, 2, 3) ← (2, 3, 1); rotated lattice points are not
lattice points, so rotated copies are explicit names.

## 3. Components

"Double" is Float64; "double-double" is `Double64` of the package `DoubleFloats`. Tests are in §5.

### 3.1 Numbers

- All numerical code is generic in a number type T.
- `Dual{N,T}`: a value in T with N first derivatives. Operations the engine uses, all of which are
  implemented and tested: +, −, ×, ÷ (including with plain numbers on either side), unary −, √, abs,
  min, max, comparisons (on values). No complex type is used inside the engine: complex formulas are
  written out in real components, so no library complex routine is differentiated.
- Used with N = 2 (∂/∂u, ∂/∂v) in production and N = 12 (all state components) in one calibration.
- **Constants in working precision.** Every constant not exactly representable (mass ratios,
  integrator coefficients, √2) is formed in T. (A double-double run with double constants stalled: the gap
  between its two finest levels stopped shrinking near 1e-19 and its energy error stayed near 1e-17,
  F§6.3.)
- **Reproducibility.** No fused multiply-add, no fast-math, no reordering of sums; no library linear
  algebra or trigonometric functions in any recorded quantity. Results are required to be identical in
  every bit for the same engine source, Julia version, package versions and machine. Identity across
  machines is not promised.

### 3.2 Start map

§2, generic in T including `Dual`, written in real components.

### 3.3 Equations of motion

**Cartesian chart.** q̇_i = v_i, v̇_i = Σ_{j≠i} m_j (q_j − q_i) / r_ij³. Independent variable t.

**Levi-Civita chart for the pair (i, j), third body k.** M_p = m_i + m_j, M = M_p + m_k,
m_pair = m_i m_j / M_p, m_out = M_p m_k / M. q = q_j − q_i = z² (z complex), **R** = q_k − c_ij,
**V** = d**R**/dt, and the time t; independent variable s, dt = |z|² ds, ′ = d/ds. Requires the centre of
mass frame.

    z″ = (h/2) z + ½ |z|² z̄ F
    R′ = |z|² V,   V′ = |z|² (M/M_p) a_k,   t′ = |z|²

    F   = m_k [(q_k − q_j)/r_jk³ − (q_k − q_i)/r_ik³]
    a_k = m_i (q_i − q_k)/r_ik³ + m_j (q_j − q_k)/r_jk³
    q_k − q_i = R + (m_j/M_p) q,   q_k − q_j = R − (m_i/M_p) q
    m_pair h = E − ½ m_out |V|² + m_i m_k / r_ik + m_j m_k / r_jk

E is the total energy, a parameter of the chart. Conversions: z = √q on the principal branch, computed
without cancellation; z′ = ½ q̇ z̄; back: q = z², q̇ = 2 z′ / z̄ (never evaluated at z = 0). The quantity
2|z′|² − h|z|² − M_p is zero along solutions; because h is taken from E, this is equivalent to energy
conservation and is recorded as a monitor, not used as an independent test. (All of the above was derived
independently and checked numerically by the mathematics reviewer, A§D.)

**Chart rule.** ρ_ij = r_ij / min(r_ik, r_jk). After each accepted step: if in a Levi-Civita chart and its
ρ ≤ ρ_out, stay; otherwise enter the chart of the pair with the smallest ρ if that is below ρ_in, else
Cartesian. On entry E is computed from the current Cartesian state, and the integrator restarts (new
initial step, summation carry cleared). ρ_in = 0.1, ρ_out = 0.2 (inherited, §10).

Not regularized: simultaneous close approach of all three bodies. Starts near the centre and the Euler
points approach it; they are covered by caps and by calibration (§7.1), not by a special treatment.

### 3.4 Integrator

**Method.** DOP853 of Hairer, Nørsett and Wanner (*Solving Ordinary Differential Equations I*, 2nd ed.,
and the published Fortran code `dop853.f`): an explicit Runge–Kutta method with 12 stages, of order 8, with
embedded estimators of orders 5 and 3. The specification below is to be checked against that source when
the module is written; the tests of §5.4 are what establish it.

For a step of length h from (t, y), with stages k₁ … k₁₂, new state y₁ = y + h Σ b_i k_i, and with
e5 = Σ (b_i − b̂_i) k_i and e3 = Σ (b_i − b̃_i) k_i the differences from the order-5 and order-3 results:

    sk_i  = atol + rtol · max(|y_i|, |y₁_i|)              atol = rtol = tol, every state component
    err5  = Σ_i (e5_i / sk_i)²,   err3 = Σ_i (e3_i / sk_i)²
    err   = |h| · err5 / √(n · (err5 + 0.01 err3))        (taken as 0 if the denominator is 0)

Accept if err ≤ 1. New step: h / fac with fac = clamp(err^{1/8} / 0.9, 1/6, 3); after a rejection the
retry uses h / min(3, err^{1/8} / 0.9), and the step following a rejection may not grow. No further
stabilisation term. First-same-as-last: the derivative at the accepted end is the first stage of the next
step. Initial step: the standard estimate from the source above (two derivative evaluations). Failure: a
step shorter than 10 units of rounding of the current independent variable, or more than 50 consecutive
rejections; recorded as a failed start. The state update uses compensated summation in double (it is
unnecessary in double-double and is omitted there). The error norm includes every component, including
the time in the Levi-Civita chart (inherited, §10).

Step lengths are plain doubles in every number type, so runs in `Dual` take exactly the steps of the
plain run, and the derivative parts are the same Runge–Kutta method applied to the linearised equations
with frozen steps. The one exception is landing (below).

**Coefficients.** From the published source, at least 30 significant digits, held as data and converted
to T. The 30-digit values satisfy the consistency conditions only to about 1e-29 to 6e-29 (measured by the
numerical-analysis reviewer on the copy in this repository, A§F). That leaves three to four decades below
a tolerance of 1e-25, which is the tightest this plan uses. Coefficients to 40 digits would be needed for
a fourth level and are not part of this plan.

**No dense output.** The kernel examines the state at the ends of accepted steps. *Landing* on a
prescribed time T is a side computation that does not alter the main sequence of steps: from the start of
the step that passes T, one step is taken whose length is solved so that it ends at T. In the Cartesian
chart with a time that carries no derivative, the length is T minus the step's start. Otherwise (the
Levi-Civita chart, or a Cartesian leg whose time carries a derivative) the length σ is found by Newton's
method on t(σ) − T with a bracket [0, h] and bisection as fallback, using dt/dσ at the step end; σ is in T
and carries derivatives, with one extra Newton update after the values have converged so that the
derivative parts are right. The landed state is then at fixed physical time, with ∇t = 0. The landed
step's error estimate must also be ≤ 1.

**Interface.** `step!(integrator)` advances one accepted step in the current chart. The rest of the engine
sees the current time (with its derivative), the Cartesian state, and `land(integrator, T)`.

### 3.5 Derivatives of reported quantities, and stretch

With the state as `Dual{2,T}`, every quantity Q computed from the state at a step end carries a derivative
at fixed fictitious time. The derivative at fixed physical time is

    ∇Q = ∇Q_step − (dQ/dt) ∇t,

with ∇t the derivative of the step-end time (zero until the first Levi-Civita leg, constant in a Cartesian
leg after one). For the positions, dQ/dt is the velocity. This correction is applied to everything
recorded: the position Jacobian, ∇E*, ∇t_peri.

Let J be the 6 × 2 fixed-time Jacobian of the positions with respect to (u, v) and `size` the largest side
of the triangle.

- **stretch** S = largest singular value of J / size. Computed in closed form from the 2 × 2 matrix
  G = JᵀJ / size², whose three entries are what is recorded (from them: both singular values and the
  direction of largest stretch, with no trigonometry). The columns are scaled before squaring so that
  nothing overflows below 1e150.
- **sideways stretch**: the same from P J, where P removes from each column its component along the
  velocity 6-vector, in the plain Euclidean inner product (for equal masses this is the mass-weighted one;
  for unequal masses the plain one is a choice, stated here). At v = 0 (the start itself) P is the
  identity. It does not depend on the fixed-time correction.
- **running maximum** S_max: the largest S at any step end so far. Stretch at a later moment can be
  smaller (measured: lower at a later snapshot of the same leg in 103 of 1,794 runs, by up to 6.8×, A§A5),
  so limits are applied to S_max.
- A non-finite or overflowing derivative part anywhere sets S_max to infinity.

### 3.6 Escape test

For body k and the pair (i, j), from the Cartesian state, with **r** = q_j − q_i:

    E_out  = ½ m_out |V|² − m_k M_p / |R|
    E_pair = ½ m_pair |ṙ|² − m_i m_j / |r|,    r_max = m_i m_j / |E_pair|,   a = r_max / 2
    e⃗     = ((|ṙ|² − M_p/|r|) r − (r·ṙ) ṙ) / M_p             eccentricity vector, e = |e⃗|
    ⟨W⟩    = −m_k m_pair a² (1 − 6e² + 15 (e⃗·R̂)²) / (4 |R|³)
    U_t    = m_k m_pair r_max² / |R|³,    ε = r_max / |R|
    E*     = E_out + ⟨W⟩,    Λ = E* / U_t

⟨W⟩ is the average, over one period of the pair with **R** held fixed, of the quadrupole term
W = −m_k m_pair (3 (r·R̂)² − |r|²) / (2|R|³); this form has no singularity at e = 0. The dipole term
vanishes because **R** is measured from the pair's centre of mass; the next term is proportional to
m_i − m_j. The remainder after W is of order |r|⁴/|R|⁵ for an equal-mass pair, that is ε² U_t, and
|r|³/|R|⁴ otherwise. |⟨W⟩| ≤ 0.625 U_t. The residual variation of E* along a leg is of order ε^{3/2} U_t.
(Formulas checked by the mathematics reviewer, A§D.)

**The escape verdict is empirical.** Λ > K is not a proof that the body never returns. Its justification
is measurement (§7.2), monitored in every run (below).

**Legs.** Body k is outgoing while **R**·**V** > 0. A leg begins at a sign change of **R**·**V** from
≤ 0 to > 0 between two step ends, located by the landing machinery to 1e-9 time units. Sign changes
entirely inside one step are not seen; this affects only bookkeeping (when snapshots are reset and how
many legs are counted), not the verdict, which is a statement about the state at the moment of decision.

**Verdicts, at a step end.**
- *escaped*: E_pair < 0, **R**·**V** > 0, ε ≤ ε₀ and Λ > K;
- *uncertain*: the same with |Λ| ≤ K; the run continues (U_t falls as 1/|R|³);
- a leg that turns back is counted, the largest Λ it reached is kept, and the run continues.
ε₀ = 1/10 is a fixed parameter of the engine (written in each file's header). K = 5 is the working value;
snapshots are kept when Λ first passes 1, 5, 10 and 100 on the current leg and the run stops at 100, so
K up to 100 is chosen when reading.

**Monitor of rule 4.** Every record holds Λ_back, the largest Λ reached at ε ≤ ε₀ on any leg that later
turned back. A production run in which Λ_back ≥ K for any start has shown the test to be wrong at that K.

**Reported time.** Two are recorded.
- t_leg: the start of the final outgoing leg (an event; depends on the leg bookkeeping).
- t_peri: the time of closest approach of the outgoing hyperbola, extrapolated back from the decision
  state. With ℰ = E_out / m_out, ℓ = R × V, a_o = M / (2ℰ), e_o = √(1 + 2ℰℓ²/M²), and F > 0 solving
  |R| = a_o (e_o cosh F − 1): t_peri = t − √(a_o³/M) (e_o sinh F − F). E_out > 0 whenever Λ ≥ 1 (since
  ⟨W⟩ ≤ 0.3125 U_t). It is a smooth function of the state, so it carries a derivative and its numerical
  uncertainty is estimated like any other quantity (§4). **Proposed as the time to plot; unmeasured**
  (§7.5, §9).

### 3.7 Kernel: one start → one record

Input: a name, a number type, a tolerance, limits. Procedure: state from the name → integrate, examining
the state at every accepted step → leg bookkeeping and escape test → stop at the first of:

| stop | recorded as |
|---|---|
| Λ passes 100 at ε ≤ ε₀ on an outgoing leg with the pair bound | `escaped` |
| S_max passes S_stop (types carrying derivatives) | `beyond` |
| t reaches t_max | `time` |
| the step cap is reached | `steps` |
| a step fails (§3.4) | `failed`, with the reason |
| the wall-clock cap is reached | `wall` |

The step cap is the deterministic limit. The wall-clock cap is a distant safety net measured with a
monotonic clock; a `wall` record is listed for rerun and is never counted as a result.

**Record.** One per start. A text line whose fields are named in the file's header.

- *identity:* name; role (`planned`, or `mirror` with the name it mirrors);
- *run:* stop reason; steps accepted and rejected; chart changes; seconds (excluded from all comparisons
  of records);
- *answer:* body (1, 2 or 3; 0 if none); end time; t_leg; number of hierarchical legs that turned back;
  Λ_back;
- *monitors:* largest |H + 1|; largest |angular momentum|; largest centre-of-mass displacement; largest
  |2|z′|² − h|z|² − M_p| in any chart leg; smallest pair distance;
- *stretch:* S_max over the whole run; the three entries of G at the end;
- *snapshots:* one for each distinct step end at which Λ first passed 1, 5, 10 or 100 on the final leg
  (with a mask saying which thresholds it serves), and one for the most advanced open hierarchical leg if
  the run ended otherwise. Each: time; E_out; ⟨W⟩; E_pair; e; e⃗·R̂; |R|; U_t; ∇E* (2); t_peri and ∇t_peri
  (2); the three entries of G and of the sideways G; S_max so far.

Derived when reading, never stored: Λ, ε, E*, the singular values and direction, "definite", "resolved".
Doubles are written in shortest round-trip decimal form; double-double values as two doubles. Missing
values have one spelling. The header of each file gives: format version; field names; engine hash; Julia
version; number type; tolerance; all limits and fixed parameters (ε₀, S_stop, caps, t_max, chart
thresholds).

### 3.8 Runner

One **coordinator** process per run and N **workers** it starts.

- **Run directory.** `config.toml` (number type, tolerance, limits, starts as lattice blocks or a file of
  names, job size, mirror share), `plan.txt` (the jobs: each a deterministic list of starts derived from
  the blocks, in an order that mixes regions), `engine.sha` (hash of every file in the engine's `src`, its
  `Project.toml` and `Manifest.toml`, plus the Julia version). Written under a temporary name, closed,
  then renamed.
- **Lock.** The coordinator creates `run.lock` exclusively and holds it open for its lifetime. A second
  coordinator cannot start while the first is alive.
- **Generations.** Each coordinator start is a new generation g. All claims and part files carry g. On
  start the coordinator scans for finished job files, validates each, and plans only the rest. Claims and
  part files of earlier generations are void.
- **Workers** are child processes with their standard input connected to the coordinator; a worker exits
  when that input closes, so workers cannot outlive their coordinator. A worker claims the next job by
  exclusive creation of `job-N.g.claim`; there is no takeover by time. If a worker exits, the coordinator
  (which knows which job it held) removes that claim so another worker may take it; a job that kills two
  workers is marked failed and reported.
- **Writing.** Records go to `job-N.g.part`. Each line is built whole and written in one call, and ends
  with a checksum of itself. When the job is done the worker writes a trailer line (record count and a
  checksum of the whole), closes the file, and renames it to `job-N.rec` with bounded retries; the rename
  refuses to replace an existing file. A job file is complete because its trailer validates, not because
  of its name: a file damaged by a crash fails validation and its job is run again.
- **Refusals.** A worker refuses to run if `engine.sha` does not match its own source. A write error stops
  the run cleanly. `init` checks free disk space against the estimated size.
- **Mirror share.** A start is also run as its mirror image when a fixed integer hash of its name (given
  in the module, not the language's built-in hash) falls in the share set in the configuration.
- **Monitoring.** A progress line every 30 s (jobs done, starts per second, counts by stop reason, mirror
  disagreements) to a log; each worker's error output to its own file; a `stop` file ends the run cleanly
  at the next job boundary.
- **Commands.** `init`, `run N`, `status`, `collect`. `collect` first verifies: every job has a valid
  trailer; the number of records equals the plan; no name and role appears twice; all headers carry the
  same engine hash. Only then does it write one file, sorted by (L, a, b, role).
- **Before the first run** the engine is precompiled once, so that workers do not contend for the compile
  cache.

Separate processes, not threads: that is what was measured (F§6.1).

### 3.9 Comparing precision levels

Levels used: double at tolerance 1e-13 (level 1), double-double at 1e-22 (level 2) and at 1e-25 (level 3).

Two runs of the same start **agree** when all of:
- (a) stop reason and body are equal;
- (b) t_peri differs by less than τ (working value 1e-6 time units for levels 2 and 3);
- (c) at a common landed time T_c (the earlier of the two runs' Λ > 5 moments, rounded down to a multiple
  of 1/64), the position gap with its along-velocity component removed, divided by size, is below g_max
  (working value 1e-6).

A level-1 answer is **confirmed** when levels 2 and 3 agree with each other, level 1 has the same stop
reason and body as level 2, and, wherever the gaps are above the rounding floor, the gap between levels 2
and 3 is smaller than the gap between levels 1 and 2 by at least a factor 100. With three levels only
level 1 can be confirmed; a level-2 answer compared with level 3 is *supported*, not confirmed.

Why the last condition: if the finer run's error is at most ρ < 1 times the coarser one's, the difference
of the two lies within (1 ± ρ) of the coarser run's true error. ρ ≪ 1 is not implied by the tolerance
ratio; it is what the shrinking of successive gaps shows. Agreement of discrete fields alone is weak:
among 1,407 starts where levels 2 and 3 gave the same body and leg start, 18 had E* differing by more than
10% (A§A3). And **errors common to all levels are invisible to this comparison**; §5.9 and §7.3 are the
checks for those.

## 4. What "definite" means

A reported quantity Q (the sign of E*, or t_peri) is **definite** in a given number type when all hold:

1. **First-order validity.** S_max < S_lim.
2. **Clear of the decision boundary.** For the body: Λ > K and |E*| ≥ c · u(E*). For the time:
   u(t_peri) ≤ the accuracy wanted.
3. **Monitors clean.** Λ_back < K; the stop reason is `escaped`.

u(Q) is the estimated numerical uncertainty of Q:

    u(Q) = |∇Q| · δ + g(Q) · η

with ∇Q the recorded fixed-time derivative with respect to (u, v); δ the equivalent uncertainty of the
start; and the second term an allowance for error that does not act like a displacement of the start
(errors enter all 12 state components; near the rim and the centre a term of about tolerance × steps was
seen with stretch below 1, A§A5), with η of the form η₀ · tol · steps and g(Q) the sensitivity of Q to the
state. The model's form and its constants δ, η₀, and the working values S_lim and c, are **fixed by the
calibration of §7.1, not assumed**. Evidence so far, on one line of starts with experimental code: error
in E* is |∇E*| times 3.6e-13 (median) and 4.0e-12 (largest) (A§A1); body unchanged against double-double
for S below 1e11 and t_leg unchanged for S below 2.3e9 (A§G).

"**Resolved**" at spacing h means h × (sideways stretch) < x₀ for both neighbours, working value
x₀ = 0.1; it is adopted only if §7.6 supports it.

## 5. Tests

Each row: what is tested, the truth it is tested against, and the pass condition. "tol" is the run's
tolerance; "ulp" a unit of rounding of the type. Unless noted, every test runs for masses (1, 1, 1) and
(1, 2, 3.5), and in double and double-double.

### 5.1 Numbers
| test | truth | pass |
|---|---|---|
| each `Dual` operation of §3.1, both argument orders | exact rational derivatives | equal to 2 ulp |
| random expressions (10,000) built from those operations | central differences in 256-bit arithmetic | relative error < 1e-12 (double), < 1e-28 (double-double) |
| `Dual{2,Double64}` and `Dual{12,Float64}` | same | same |
| a circular pair and an exactly radial orbit through collision | — | no NaN in any value or derivative |

### 5.2 Names and start map
| test | truth | pass |
|---|---|---|
| reduction: (L, a, b) and (L+1, 2a, 2b) | — | same name, state identical in every bit |
| one named start, e.g. (2, 1, −1) | positions written out by hand in the test as closed forms | 1e-15 (double), 1e-30 (double-double); sign of the signed area and which side is shortest as computed by hand |
| \|s\| = 1, H = −1, centre of mass, velocities | definitions | ≤ 8 ulp at every level-9 wedge point |
| forward map of the state | s | ≤ 8 ulp |
| double-double state | 256-bit evaluation of §2 | 1e-30 |
| mirror | the explicit formula of §2 | equal to 4 ulp |
| derivative | central differences in double-double | relative 1e-12 |
| wedge enumeration at level 9 | a separately written brute-force integer predicate | identical sets; no b = 0 point; spacing √2/512 |
| centre and Euler point (allowed in tests only) | equilateral triangle of side 3; collinear with outer bodies at ±2.5 | 1e-14 |

### 5.3 Equations
| test | truth | pass |
|---|---|---|
| Cartesian → chart → Cartesian with no step; 3 pairs × 2 orders × 16 orientations including q on the negative real axis | identity | 4 ulp in all 12 components |
| two-body problem in the chart: e = 0, 0.5, 0.99 and exactly radial (through collision), 8 orientations | closed-form Kepler position and time at prescribed times | ≤ 100 tol |
| Lagrange equilateral circular solution, chart forced on, each pair and order, 10 periods | closed form (ω² = M/d³) | ≤ 1000 tol at prescribed times |
| figure-eight orbit (published initial conditions), chart forced on each pair in turn | return after one period | as close as the Cartesian run, ≤ 1000 tol |
| chart forced on against Cartesian, 20 random states × 3 pairs × 2 orders | each other | ≤ 1000 tol |
| homothetic collapse from the centre and from the Euler point | radial Kepler closed form (collision at T = (π/2) r₀^{3/2}/√(2GM′)) at 0.5 T and 0.9 T | ≤ 100 tol; shape preserved to 1e-12 |
| scaling symmetry q → λq, v → λ^{−1/2} v, t → λ^{3/2} t, λ = 7.3, 50 states | scaled orbit | body equal; times scaled to 1000 tol × S |
| energy after a full chart leg (entry, ≥ 100 steps, exit) | energy before entry | ≤ 100 tol |
| chart changes | — | at most 1 per 10 accepted steps on 100 test orbits |
| time reversal through ≥ 5 chart changes | the start | ≤ 1000 tol × S(T) |

### 5.4 Integrator
| test | truth | pass |
|---|---|---|
| all 200 order conditions through order 8, in 256-bit arithmetic | zero | residual < 1e-28 |
| the order-5 and order-3 embedded weights | their order conditions | residual < 1e-28 |
| nodes against row sums | equality | < 1e-28 |
| fixed-step runs in double-double on Kepler e = 0.5, halving h four times | closed form | fitted order in [7.8, 8.2] |
| adaptive runs, Kepler and a smooth three-body arc | closed form; the Lagrange solution | global error ≤ 1000 tol for tol 1e-8 … 1e-13 (double), 1e-16 … 1e-25 (double-double) |
| first-same-as-last on and off, through chart changes, rejections and landings | each other | identical in every bit |
| energy drift at tol 1e-13 over t = 100 on three named orbits | zero | ≤ 1e-10 |
| ladder: double-double at 1e-19, 1e-22, 1e-25 on 20 starts spread over the wedge, states at landed times | — | each gap ≤ 1/100 of the previous; energy error at 1e-25 ≤ 1e-22 |
| 256-bit arithmetic at 1e-25 on 6 starts | double-double | ≤ 1000 tol × S |
| landing | Kepler closed form at that time, including a time within 1e-6 of collision; \|t − T\| | ≤ 100 tol; ≤ 4 ulp |
| `Dual` run | plain run | values identical in every bit |

### 5.5 Stretch
| test | truth | pass |
|---|---|---|
| J at landed times inside a chart leg, in a Cartesian leg after one, and before any; starts with S ≈ 1e4, 1e7, 1e10 | differences of double-double plain runs with start displacement 1e-14 | relative error of J < 1e-3 |
| ∇H, ∇(angular momentum), ∇(centre of mass) from the derivative parts | zero (all starts have the same values) | ≤ 1e-12 × S |
| the symplectic form of the two derivative columns | zero (it is zero at rest) | ≤ 1e-10 × S² |
| fixed-time correction | J from a landed state against J from the nearest step end corrected by §3.5 and advanced by the velocity | relative 1e-6 |
| singular values and direction from G | constructed J with ratio 1, 2e4, 1e12 | singular values to 1e-10 relative (the smaller to 1e-10 × the larger); direction to 1e-10 |
| overflow | derivative parts set to 1e200 | S_max = infinity, no NaN comparison |
| 12-direction tangent against 2-direction stretch, 500 starts | — | report-only: the ratio's distribution (used in §7.1) |

### 5.6 Escape formulas
| test | truth | pass |
|---|---|---|
| ⟨W⟩ | quadrature of W over the pair's orbit at 16 orientations, e = 0, 0.3, 0.6, 0.9, 0.99 | 1e-10 relative |
| elements a, e, e⃗·R̂ from a constructed pair | the constructing values | 1e-12 |
| W | exact interaction minus monopole on random hierarchical configurations | remainder ∝ \|r\|⁴/\|R\|⁵ (equal pair) and \|r\|³/\|R\|⁴ (unequal): fitted slopes within 0.2 |
| E* along a constructed binary plus distant body, ε = 0.1 | — | peak-to-peak E*/U_t ≤ 0.05, and falling along the leg |
| t_peri | a two-body hyperbola with known pericentre time | 1e-10 |
| constructed scatterings in which bodies 1, 2, 3 in turn are the hyperbolic escaper | the constructed body | equal |
| two outgoing legs, the first reaching Λ > 1 then turning back | constructed | turned-back count 1; snapshots from the second leg; t_leg at the constructed turning time to 1e-8; Λ_back as constructed |

### 5.7 Kernel
| test | truth | pass |
|---|---|---|
| with and without derivatives | each other | all non-derivative fields identical |
| each stop reason | constructed case | reason as constructed |
| S_stop on against off, on a line of 2,049 explicit starts | each other | every start definite without the stop has an identical record with it |
| record invariants on every record | — | snapshot times non-decreasing and ≤ end time; t_leg ≤ first snapshot; ε ≤ ε₀ at snapshots; smallest ≤ sideways ≤ full stretch; S_max non-decreasing |
| golden record: a distinct sentinel in every field | a separate minimal parser typed from §3.7 by column | every field equal |
| edge starts: (20, a, −1) for several a; one lattice step inside the rim; next to the −60° edge | — | ends within caps; no definite verdict with S_max ≥ S_lim |

### 5.8 Runner
| test | pass |
|---|---|
| same list with job sizes 50 and 500 and with 1 and 18 workers | collected files identical except the seconds field |
| kill one worker; kill all; kill during a rename; kill mid-line | collected file identical (except seconds) to an uninterrupted run's; no duplicate or missing start |
| suspend a worker for longer than any timeout, then resume | no job processed twice |
| start a second coordinator while the first lives | refused |
| kill the coordinator | every worker exits within 10 s |
| truncate or zero-fill the tail of a finished job file | detected; job rerun |
| change one byte of the engine source | workers refuse |
| throughput on 18 workers | ≥ 0.8 × 18 × one worker |
| all of the above on Windows | — |

### 5.9 Independent checks on the whole chain
These share as little as possible with the engine's regularized path. Each on 200 starts chosen by hash
across the wedge with S_max < 1e8 (plus the stated variants); pass in each: same body (after the stated
relabelling) and |Δt_peri| ≤ 1000 × ulp × S_max.

| check | what it does not share with production |
|---|---|
| Cartesian chart only, double-double at 1e-22 | every Levi-Civita formula and the chart rule |
| all six relabellings of the bodies applied to the start state | body indexing; pair selection |
| disk rotated by +120° and −120° (explicit names) | the start map's orientation; labels |
| frame rotated by 1 radian | rounding; the branch of √q |
| mirror | (weak alone: it cannot see a 1 ↔ 2 mislabel) |
| chart thresholds (0.05, 0.1) and (0.3, 0.6) | the chart rule's values |
| a third-party integrator used in the test only (force law retyped in the test), 20 starts to t = 20 in double-double | the Runge–Kutta core |

### 5.10 Level-comparison tools
Synthetic record sets with an injected stall (gaps 1e-3, 1e-4, 1e-4), an injected body disagreement, and
two levels agreeing on discrete fields with E* 10% apart. Pass: each is flagged.

## 6. Layout and dependencies

    escape-engine/              a Julia package
      Project.toml, Manifest.toml (committed)
      src/                      one file per component of §3
      data/                     integrator coefficients, with their source cited
      test/                     the tests of §5
      experiments/              the experiments of §7; outputs go to output/escape-engine/<name>/
      README.md

Dependencies: `DoubleFloats` (and what it brings, pinned by the manifest); from the standard library
`Test`, `SHA`, `CRC32c`, `Printf`, `TOML`. A third-party integrator is a dependency of the test
environment only. Runs record the engine hash, not a git commit; a run refuses to start if the engine
directory has files not included in the hash.

Experimental code written on 2026-11-23 (`slop/langbench`, `slop/trust`, `slop/stretch`, `slop/escape`)
stays where it is as the record of how the findings were obtained.

## 7. Experiments, after the tests pass

Each begins with a pilot (rule 7). Each has criteria fixed here, before it runs.

**7.1 Calibration across the wedge.** Starts: 10,000 lattice starts at level 9 chosen by hash, plus 500 in
each of five strata: the rows nearest b = 0; next to the −60° edge; next to the rim; the rim corner near
−60°; rings around the centre and around the Euler point. Each at levels 1 (with stretch), 2 and 3; a
12-direction tangent on 500 of them.
Produces: the error model of §4 (δ, η₀) fitted so that it bounds the observed error of E* and t_peri in
every confirmed start; S_lim; c.
Pass: (i) at least 60% of the 10,000 are confirmed or have S_max above 1e12; (ii) with the fitted model and
the working K, zero wrong bodies among definite starts, with at least 3,000 definite starts; (iii) no
stratum has a wrong definite start; (iv) the largest observed error is at most 1/10 of the model's
allowance at the adopted c. Reported: the share definite in each stratum.
Estimated cost: 12,500 × 5.7 CPU-seconds (the segment's mean for levels 2 and 3 with the experimental
kernel, A§G) ≈ 20 CPU-hours; the strata near the centre may cost far more (a start at ρ = 1e-3 took about
100,000 steps by t = 20, A§A9), which the pilot measures.
A bound on the rate of wrong definite answers of 1e-4 would need about 30,000 confirmed definite starts;
this experiment gives about 1e-3.

**7.2 The escape test.**
(a) *Constructed scan*, no orbit integration of a full start needed: a bound pair with e ∈ {0, 0.3, 0.7,
0.9, 0.99}, 8 phases, 8 orientations, a third body at ε = 1/10 with speed set so that Λ ∈ {±5, ±6, ±10},
integrated in double-double at 1e-22 until ε = 1/2000 or the body turns back. Pass: no wrong sign at
|Λ| ≥ 5; |E*(ε = 0.1) − E_out(final)| ≤ 0.1 U_t.
(b) *All legs closed.* A line of 2,049 explicit starts run to t = 3000 and beyond until every hierarchical
leg has either turned back or reached ε = 1/2000, in double-double for legs with |Λ| < 10. No leg is
excluded. Pass: no leg with |Λ| > 5 at ε ≤ ε₀ has the other outcome; Λ_back < 5 throughout.
Evidence so far (experimental code, same double run read later, finished legs only): no wrong call among
3,441 finished legs, of which 9 had |Λ| ≤ 5; 64 open legs, 17 of them with |Λ| ≤ 5, were not scored; no
returned leg had Λ above −15.6 (A§A6).

**7.3 Independent checks.** The table of §5.9 run in full, and the Cartesian-only double-double check
extended to 1,000 starts including starts with close approaches. Pass as in §5.9.

**7.4 Inherited choices.** The measurements of §10. Report-only; each ends in a recorded decision.

**7.5 Which time to report.** On the 7.1 starts: t_peri at the Λ > 5 and Λ > 100 snapshots, and t_leg.
Report-only: how much t_peri moves between the two snapshots, and how its estimated uncertainty compares
with its observed error against level 2.

**7.6 Neighbours and subdivision, by replay.** (a) A lattice line of 2^11 + 1 starts and (b) a fully
computed 256 × 256 lattice patch, plus one further level of refinement inside every interval or cell a
rule calls resolved. Rules: "ends differ"; "spacing × sideways stretch in (x₀, X)" for X = 1, 3, 10, 100;
both; and for (b) cells split only across the direction of largest stretch.
Pass for adopting x₀: zero disagreements between neighbours with spacing × sideways stretch < x₀, over at
least 100 distinct strips (not pairs). Pass for adopting a rule: zero intervals or cells called resolved
whose refinement disagrees, and fewer starts than computing everything for the same resolved structure.

**7.7 First map.** The wedge at level 9 (about 137,000 starts) through the runner with a mirror share of
2%, only after 7.1 to 7.3 pass. Pass: Λ_back < K in every record; every mirror pair with both definite
agrees (body under 1 ↔ 2, |Δt_peri| within the estimated uncertainties); zero disagreements between
definite, resolved neighbours. Reported: stop reasons; shares definite and resolved; cost.

**Comparisons with the experimental code (report-only, never a gate).** The experimental segment is
regenerated from its endpoint formula as explicit names, and the engine's bodies are compared with the
experimental kernel's. Differences in times are expected.

## 8. Order of work, with gates

1. Numbers, names, start map (§3.1, §3.2; tests §5.1, §5.2).
2. Equations and integrator (§3.3, §3.4; §5.3, §5.4).
3. Stretch and escape formulas (§3.5, §3.6; §5.5, §5.6).
4. Kernel (§3.7; §5.7).
5. Runner (§3.8; §5.8), so that every experiment runs through it.
6. Level-comparison tools and the independent checks (§3.9; §5.9, §5.10).
7. Experiments 7.1 to 7.6, each with its pilot.
8. First map (7.7).

Steve reviews at every gate.

## 9. Decisions for Steve

1. The directory `escape-engine/` and the layout of §6.
2. DOP853 with switching Levi-Civita as the first implementation. It is the only combination measured, and
   has not been compared with alternatives.
3. Step-end examination and landing by re-stepping, with no dense output (§3.4).
4. "Definite" as three conditions with constants set by calibration (§4), replacing "stretch below 1e8".
5. t_peri as the time to plot (§3.6), pending 7.5.
6. The stop on stretch, S_stop (§3.7), pending its test.
7. The calibration of 7.1 (about 20 CPU-hours or more) before any map.
8. Values still to be set, each from a pilot: t_max; the step cap per number type; the wall-clock cap;
   S_stop; job size (by target minutes); the mirror share (2% proposed); the number of workers.
9. Policy: a failed, capped or `wall` start is recorded once and never silently retried; a separate
   command reruns listed starts into a new generation.
10. Coefficients stay at 30 digits (three to four decades of margin at 1e-25); 40 digits only if a fourth
    level is wanted.

## 10. Inherited or provisional choices

| # | choice | origin | status |
|---|---|---|---|
| 1 | tolerance 1e-13 in double | earlier JS | unmeasured; 7.4: the error constant and cost at 1e-12, 1e-13, 1e-14 (if it does not fall at 1e-14, rounding dominates) |
| 2 | chart thresholds 0.1 / 0.2 | earlier JS | unmeasured; 7.4: state gap against level 2, and cost, at three settings; invariance of answers is §5.9 |
| 3 | equal absolute and relative tolerance, every component, including the chart's time | earlier JS | unmeasured; 7.4 |
| 4 | one pair regularized; nothing for triple approaches | earlier JS | accepted; the cost near the centre is measured in 7.1 |
| 5 | E recomputed on entering a chart | earlier JS | accepted; monitored by the energy record |
| 6 | size = largest side | this work | accepted |
| 7 | double-double tolerances 1e-22, 1e-25 | this work | supported by a six-start ladder (F§6.3); the ladder test of §5.4 widens it |
| 8 | ε₀ = 1/10; K = 5; stop at Λ = 100 | this work | from one line of starts (F§6.10); 7.2 |
| 9 | S_lim, c, δ, η₀ | this work | set by 7.1 |
| 10 | x₀ = 0.1 | this work | from 16 strips on one line (A§C10); 7.6 |
| 11 | t_max = 1000 | earlier JS | 160 of 2,049 segment starts escape between t = 1000 and 3000 in double; how many of those are definite is unmeasured; decided with S_stop from a pilot |
| 12 | S_stop | this work | unmeasured; §5.7 and a pilot |
| 13 | examining step ends instead of a 0.05 grid | this work | unmeasured; cost and answers compared in a pilot |
| 14 | 30-digit coefficients | published source | floor about 1e-29 to 6e-29 (A§F) |
| 15 | energy −1, masses (1, 1, 1) | the problem | fixed |

## 11. What is established and what is not

Established by measurement with experimental code (not the engine), on one line of 2,049 starts unless
stated; each item says what it rests on.
- Julia runs the earlier double-precision method 2.4–2.6× faster than the JS, with identical bits (400
  random starts, F§6.1).
- Every formula of §2, §3.3, §3.5, §3.6 was derived independently and found correct (A§D).
- Double-double converges as a ladder once constants are in working precision: six starts, to t = 80
  (F§6.3).
- A one-direction derivative carried through the integration matched finite differences on 40 random
  starts to t = 40 (F§6.2; no output was saved). The (u, v) derivative of the start map alone matched to
  8e-10 (F§6.6).
- Double's body agreed with double-double's (two tolerances of the same code, same equations and escape
  test) for stretch below 1e11: 977 starts in 437 contiguous runs with the earlier escape test (F§6.6);
  982 with the energy test, of which 3 differ in t_leg by one grid step, the first at stretch 2.3e9 (A§G).
- Neighbouring starts gave the same body in all 153 pairs (16 contiguous runs) with spacing × sideways
  stretch below 0.1 (F§6.9).
- E* predicted the same double run's later outer energy to 0.042 U_t at ε = 1/10, and E_out to 0.64 U_t,
  on 1,954 escaped legs (F§6.10).

Not established:
- any of the above away from that one line, in particular near the centre, the rim and the wedge's edges;
- that the equations, the chart rule or the escape test are right beyond the checks above: no comparison
  so far is independent of them;
- that an error is proportional to tolerance (the only scan was in a withdrawn experiment, F§6.8), and
  that two runs one decade apart can agree by chance (same source);
- the error model of §4;
- anything about t_peri, S_stop, or step-end examination.

## 12. How the audit was handled

Every item of `escape-engine-audit.md` is accepted. Where:

| audit item | here |
|---|---|
| A1 margin ignores numerical error | §4 condition 2; §3.5 correction for ∇E*; 7.1 |
| A2 time depends on the step sequence | t_peri (§3.6); root-found t_leg; tolerances in §3.9, §5.9; 7.5 |
| A3 "settled" | §3.9 rewritten; §5.10 |
| A4 shared errors | §5.9; 7.3; monitors in the record |
| A5 error model, special places, running maximum | §3.5 S_max; §4; 7.1; 12-direction tangent |
| A6 unscored legs, circular truth | 7.2; Λ_back |
| A7 empirical verdict | §3.6 |
| A8 overflow | §3.5; §5.5 |
| A9 cost near the centre | 7.1 pilot; §10 item 4 |
| B1–B10 tests | §5 throughout; criteria in §7 |
| C1–C11 evidence | §11 restated; §3.1 stall figures; §3.6 figures. C9: the 0.88 was the figure at ε = 1/2; at ε ≤ 1/10 it is 0.64, within the bound |
| D1–D6 mathematics text | §2 symmetry; §3.5; §3.6; §3.9; notation |
| E1–E12 software | §3.8; §3.7 record; §2 names; §6; §8 order; §9 decisions |
| F integrator specification | §3.4 |

## 13. Second review

Reviewers of this version are asked: (1) is every audit item actually addressed, and has any change
introduced a new error; (2) are the new pieces sound (§4, t_peri, §3.9, landing with derivatives, the
runner of §3.8); (3) can each test in §5 and each criterion in §7 fail, and are the tolerances plausible.
