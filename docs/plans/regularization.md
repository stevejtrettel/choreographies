# Regularization and the free-fall escape map: what we learned

Status: **deferred** (2026-10-30). This records what we measured, what the
Mathematica notebook `RegularizedPlanar3BPforPlaying.nb` contains, and what
implementing it would involve, so we can pick it up later without redoing
the reading.

Sources:
- X. Li and S. Liao, *Collisionless periodic orbits in the free-fall
  three-body problem*, arXiv:1805.07980 (our data files
  `data/ics/li-liao-2018-free-fall.json`, Tables A1 and A2).
- R. Moeckel and R. Montgomery, *Symmetric regularization, reduction and
  blow-up of the planar three-body problem*, arXiv:1202.0972.
- The notebook `RegularizedPlanar3BPforPlaying.nb` (Steve's Downloads,
  2026-10-30), which implements the Moeckel–Montgomery formulation.

---

## 1. Why regularization came up

The free-fall demo lets you click a starting point (x, y) for mass 3, with
masses 1 and 2 at rest at (∓1/2, 0). The next idea was an **escape map**:
color each starting point by which body eventually escapes. Brake orbits
often pass extremely close to binary collisions, where the plain
integrator struggles.

## 2. Measurements

All in Node, DOP853, one core, equal masses. The benchmark is 600 random
points in the region `x ≥ 0, y ≥ 0, (x + 1/2)² + y² ≤ 1`, run until one body
escapes or t = 200.

**Escape test** (prototype): body k has escaped if
- it is far from the other pair (`R > 5` and `R > 10 r_ij`),
- it is moving away (`R·V > 0`),
- its energy relative to the pair's center of mass is positive (hyperbolic),
- and the remaining pair is bound.

### Plain integration

| tol | mean / median per point | escaped | step size collapsed | undecided at t = 200 |
|---|---|---|---|---|
| 1e-9 | 38 / 16 ms | 547 (91%) | 24 (4%) | 29 |
| 1e-11 | 61 / 27 ms | 528 (88%) | 38 (6%) | 34 |

Escape times: median ≈ 16, 90th percentile ≈ 70.

### Which body escapes is only determined for quick escapes

The escaping body was compared at tol 1e-11 and 1e-13:

| escape time | points | same escaping body at both tolerances |
|---|---|---|
| < 5 | 102 | 97% |
| 5–10 | 87 | 87% |
| 10–20 | 81 | 53% |
| 20–40 | 90 | 43% |
| > 40 | 83 | 34% (no better than a random pick from three) |

**This is the main lesson.** Long chaotic interplay makes the outcome depend
on round-off. Regularization only addresses the 4–6% of points that end in
step-size collapse. The ~40% that are unresolved by chaos need much higher
precision; that is why Li & Liao used "clean numerical simulation", a
multiprecision Taylor method with 100+ digits.

### Global time renormalization is not enough

We tried Antoñana et al.'s global time renormalization (literature.md §3).
Integrate in τ with `dt/dτ = s(q, v)` and
`s = [Σ (|v_i − v_j|/r_ij)² + Σ (m_i + m_j)/r_ij³]^(−1/2)`, with `t` as an
extra state variable.

- **Most points:** fine, 5–85 ms each.
- **Near head-on collisions:** it fails. From (0.474, 0.031), next to mass 2,
  the two bodies fall straight at each other. `s` drops to 1e-17, and physical
  time stalls at t = 0.01 after 200,000 steps.
- **Other close passes:** two other points pass within `s ≈ 1e-15` and come out
  with nonsense (t jumps to ~300 in about 100 steps).

Rescaling time slows the integration down near a collision but cannot carry
it *through* one. That takes **coordinate regularization** (Levi-Civita
type), which turns a binary collision into a smooth bounce.

### Cost estimates for an escape map (plain integration)

The region has area ≈ 0.31.

| grid spacing | points | 1 core, tol 1e-9 | 8 Web Workers |
|---|---|---|---|
| 0.01 | ≈ 3,000 | ≈ 2 min | ≈ 15 s |
| 0.005 | ≈ 12,000 | ≈ 8 min | ≈ 1 min |
| 0.0025 | ≈ 49,000 | ≈ 30 min | ≈ 4 min |

Classifying each point at two tolerances (needed to mark unresolved points)
roughly doubles these. For comparison, Li & Liao scanned at 0.0001 spacing
(~3·10⁷ points) offline.

## 3. Lessons from Li & Liao (arXiv:1805.07980)

- **Setup:** bodies at rest at (−1/2, 0), (1/2, 0), (x, y), G = 1. Mass 3's
  start ranges over **region D**: `x ≥ 0, y ≥ 0, (x + 1/2)² + y² ≤ 1`.
- **Search:** a scan with step 1e-4 using dop853 in doubles, keeping candidates
  with return proximity `‖y(T) − y(0)‖ < 0.05`. Then Newton–Raphson on
  (x, y, T), then verification by clean numerical simulation. Orbits are
  accepted when `‖y(T) − y(0)‖ < 1e-6`, with period below 200 and minimum
  distance above 1e-6.
- **Result:** 234 orbits over 6 mass ratios, classified by free-group words on
  the shape sphere (Montgomery's method).
- **Our check of their tables in doubles** (recorded in the data files):
  - Table A1 (1, 1, 1): 22 of 30 return within 3e-5.
  - Table A2 (1, 0.8, 0.8): 18 of 29.
  - The failures pass within ~1e-5 of a binary collision.

## 4. The notebook: Moeckel–Montgomery symmetric regularization

The notebook builds the planar three-body problem in stages. Each stage is a
Hamiltonian whose vector field Mathematica derives symbolically
(`D[H, ·]`), then integrates with `NDSolve` (`OrbitM`).

**Notation:**
- masses `m1, m2, m3`, total `M`;
- angular momentum `μ`;
- energy `h` (the notebook uses `h` for the energy value itself);
- `r` = size (`r² = I`, moment of inertia);
- `pr` = its momentum.

### 4.1 Coordinates and conversions (complex numbers as pairs)

**Relative ("symmetric") coordinates:**
- positions `X12 = q1 − q2`, `X31 = q3 − q1`, `X23 = q2 − q3`, so
  `X12 + X31 + X23 = 0`;
- momenta `Y_ij = (m_j p_i − m_i p_j)/M`;
- back to Cartesian momenta: `p1 = Y12 − Y31`, `p2 = Y23 − Y12`, `p3 = Y31 − Y23`.

> **Likely typo in the notebook:** `CartesianToSymmetric` gives the
> y-component of `Y12` as `(m1 py1 − m2 py2)/M`, but the x-component as
> `(m2 px1 − m1 px2)/M`. The pattern of `Y31` and `Y23`, and consistency with
> `SymmetricToCartesian`, say the y-component should be
> `(m2 py1 − m1 py2)/M`. It makes no difference for equal masses (all of the
> notebook's examples). To confirm with Richard before using unequal masses.

**Size and shape ("radial-angular"):**
- `r = √[(m1m2|X12|² + m1m3|X31|² + m2m3|X23|²)/M]`;
- `pr = ⟨X, Y⟩/r`;
- the remaining momentum has its radial and rotational parts removed, using the
  mass-weighted dual of X (`SymmetricDual`, `SymmetricDualTimesI`).

**Regularized (Levi-Civita on every pair):**
- positions `z_ij = √X_ij` (principal branch; for `X` on the negative real
  axis, `√X = i√|X|`);
- momenta `η_ij = 2 Y_ij · conj(z_ij)`;
- inverse `Y_ij = η_ij / (2 conj(z_ij))`.

**Quadratic (Lemaître):** two complex numbers `x1, x2` with
`z12 = 2i x1 x2`, `z31 = x1² + x2²`, `z23 = i(x1² − x2²)`.
- Then `z12² + z31² + z23² = 0` holds identically (`X12 + X31 + X23 = 0`).
- Inverse: `x1² = (z31 − i z23)/2`, `x2² = (z31 + i z23)/2`, with the overall
  sign chosen so `z12 = 2i x1 x2` (the notebook's `RegularizedToQuadratic`).

**Sphere forms:**
- equilateral `w ∈ R³` (unregularized);
- `c ∈ R³` (regularized, `c` = "cross product" of the `(x_ij, y_ij)` vectors).

### 4.2 `Hmu`: reduced, not regularized

With `y1 = Y12 − Y31`, `y2 = Y23 − Y12`, `y3 = Y31 − Y23`, `r_ij = |X_ij|`,
and `Xsq = (m1m2 r12² + m1m3 r31² + m2m3 r23²)/M`:

```
Hmu = pr²/2 + μ²/(2r²) + Xsq/r² · (|y1|²/(2m1) + |y2|²/(2m2) + |y3|²/(2m3))
      − √Xsq/r · (m1m2/r12 + m3m1/r31 + m2m3/r23)
```

Equations of motion, for each pair (`X = x + iy`, `Y = u + iv`):

```
ẋ = ∂H/∂u − μ y/r²     ẏ = ∂H/∂v + μ x/r²
u̇ = −∂H/∂x + μ v/r²    v̇ = −∂H/∂y − μ u/r²
ṙ = ∂H/∂pr             ṗr = −∂H/∂r
```

### 4.3 `Hmutilde`: reduced and regularized

Here `r_ij = |z_ij|²`, which is the mutual distance.

```
π1 = η12 conj(z31) − η31 conj(z12)
π2 = η23 conj(z12) − η12 conj(z23)
π3 = η31 conj(z23) − η23 conj(z31)
Xsq = (m1m2 r12² + m1m3 r31² + m2m3 r23²)/M
zsq = r12 + r31 + r23
τ   = r12 r31 r23 / zsq³                 (≤ 1/27, equality at the equilateral triangle)

H̃ = τ pr²/2 + τ μ²/(2r²)
    + Xsq/(r² zsq³) · (|π1|² r23/(8m1) + |π2|² r31/(8m2) + |π3|² r12/(8m3))
    − √Xsq/(r zsq³) · (m1m2 r31 r23 + m3m1 r12 r23 + m2m3 r12 r31)
    − h τ
```

This is a Poincaré time transformation `H̃ = τ (H − h)` at the level `H̃ = 0`,
with fictitious time `s`, `dt/ds = τ`. Every binary collision `z_ij = 0` is
regular.

Equations, for each pair, with `k = 1/2`:

```
ẋ = ∂H̃/∂u − k μ τ y/r²       ẏ = ∂H̃/∂v + k μ τ x/r²
u̇ = −∂H̃/∂x + (2−k) μ τ v/r²   v̇ = −∂H̃/∂y − (2−k) μ τ u/r²
```

The notebook first writes a version with `2μτ` in the momentum equations,
then overrides it with this `k` version.

The vector field is multiplied by **27**, so effectively `dt/ds = 27τ ≤ 1`.

**Constraints** (`TestFunction2`): `Σ z_ij² = 0` (two real equations), plus
the two momentum conditions.

### 4.4 `Hquad`: Lemaître's quadratic form

In `x1, x2, η1, η2`:
- `fs = |η1 x2 − η2 x1|²`;
- `τ/λ = M·Xsq² / (4 m1m2m3 zsq⁴)`;
- `r_ij`, `Xsq`, `zsq`, `τ` as in §4.3, with `z_ij` given by the quadratic map.

```
Hquad = τ pr²/2 + τ μ²/(2r²) + (τ/λ)/(4r²) · fs
        − √Xsq/(r zsq³) · (m1m2 r31 r23 + m3m1 r12 r23 + m2m3 r12 r31)
        − h τ
```

Equations:
- `ẋ = ∂H/∂η` (for each of `x1`, `x2`);
- `ėx = −∂H/∂xx + 2μτ ey/r²`, `ėy = −∂H/∂yy − 2μτ ex/r²`;
- `ṙ`, `ṗr` from `H`;
- the whole field ×27.

Constraints (`testeq`): `Σ (ex·xx + ey·yy) = 0` and
`Σ (ex·yy − ey·xx) = 0`. There are only **10 variables**, and
`Σ z² = 0` holds automatically.

`Hregsph` is the same system on the sphere `c ∈ R³` (8 variables).

### 4.5 Examples and recorded checks in the notebook

Examples:
- the figure-eight (Simó's 8-digit initial condition);
- the Broucke–Hénon orbit (masses 1/3);
- a "positive spin" orbit (μ ≠ 0).

Each is run in `Hmu`, the equilateral forms, `Hmutilde`, `Hquad`, and
`Hregsph`, with energy checked at every conversion.

Recorded output, figure-eight in `Hmutilde` at s = 10:
- constraint drift `{3.1e-8, −5.8e-15, −7.2e-8}`;
- energy `4.1e-9` (default `NDSolve` precision).

### 4.6 Facts that matter for us

- **At zero angular momentum the coordinates give the actual planar motion,**
  not just its shape. All our orbits so far have J = 0: brake orbits, Alex's
  Orbit, the figure-eight, Šuvakov's. So results can be drawn directly.
- **Fixed-energy formulation:** `h` is a parameter, set from each initial
  condition.
- **Triple collision is not regularized** (that needs McGehee blow-up). The
  corner (0, √3/2) of region D is the equilateral brake orbit, which collapses
  straight into triple collision, so points near it stay hard.
- **Physical time** isn't tracked in the notebook. We would add `t` as a state
  variable with `dt/ds = 27τ`.

## 5. If we implement it: a plan

1. **Port `Hquad`** (10 variables, constraint automatic) as an `OdeSystem` in
   `s`, with `t` appended. Derive the gradient by hand; **test every
   derivative against finite differences**. Port the conversions to and from
   Cartesian.
2. **Tests:**
   - coordinate round trips;
   - `H̃ ≈ 0` and the constraints preserved;
   - agreement with plain DOP853 at matched physical times on orbits without
     close encounters (the figure-eight, F15);
   - passing through the head-on collision from (0.474, 0.031);
   - the Pythagorean problem (a brake orbit): closest approach ≈ 4e-4 at
     t ≈ 15.83, and the known escape.
3. **Physical-time sampling:** find `s` with `t(s)` = frame time, by
   root-finding on dense output (`t` is increasing in `s`).
4. **Cross-check against the notebook:** ask Steve or Richard to run one
   shared case (e.g. F15) in Mathematica and send values.
5. **Rerun the benchmark** in §2 to measure the gain.

Effort: substantial. Expect most of the time in step 1's derivatives and the
conversions' branch and sign conventions.

## 6. Decision (2026-10-30)

Defer regularization. The measurements in §2 show it would recover only the
~5% of points that end in collisions, while ~40% of the escape map is
unresolved for a different reason: chaotic sensitivity, which only higher
precision addresses.

If we build the escape map first, the simple route is:
- plain DOP853;
- each point classified at two tolerances;
- color by escaping body (brightness by escape time) where they agree;
- **gray** where they disagree, the step size collapses, or nothing escapes
  by the cutoff.
