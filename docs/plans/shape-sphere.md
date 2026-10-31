# Shape sphere and initial conditions on it

How we coordinatize planar three-body shapes, and how a point of the shape
sphere becomes an initial condition (first: brake orbits). Formulas below
were checked numerically on 2026-10-30, for masses (1,1,1), (1,2,10), and
(3,4,5). Sources: Montgomery, *The three-body problem and the shape sphere*
(arXiv 1402.0841); Moeckel–Montgomery–Venturelli, *From brake to syzygy*
(arXiv 1109.1089). See also [literature.md](literature.md) §1.

Status: **draft.** The decisions in §5 are open.

---

## 1. From configuration to shape

Masses `m1, m2, m3`, with `M = m1 + m2 + m3`. Positions are complex numbers
`q1, q2, q3`, with center of mass at 0.

**Jacobi vectors** (mass-weighted):

```
μ1 = m1 m2 / (m1 + m2)                 μ2 = m3 (m1 + m2) / M
Z1 = √μ1 · (q1 − q2)                   Z2 = √μ2 · (q3 − c12),   c12 = (m1 q1 + m2 q2)/(m1 + m2)
```

Then `I = Σ m_i |q_i|² = |Z1|² + |Z2|²` (checked), and when the total
momentum is zero, `K = ½(|Ż1|² + |Ż2|²)`.

**Hopf map** `w ∈ R³`:

```
w1 = ½ (|Z1|² − |Z2|²)          w2 + i w3 = Z1 · conj(Z2)
```

The length is `|w| = I/2` (checked). The **shape** is the unit vector
`s = w/|w| ∈ S²`. It forgets size and rotation, and keeps reflection, so it
distinguishes orientation.

**Area.** `w3 = 2 √(m1 m2 m3 / M) · Δ` with `Δ = ½ (q2 − q1) ∧ (q3 − q1)`,
the signed area, positive when 1 → 2 → 3 runs counterclockwise (checked). So:
- the equator `s3 = 0` is the set of collinear shapes (syzygies);
- the upper hemisphere holds the counterclockwise triangles.

**Metric** (for later): the shape space carries `|dw|²/(2|w|)`, a cone over
a round sphere of radius ½.

## 2. Special points (equal masses, unit sphere)

| Point | `s` | Meaning |
|---|---|---|
| B12 | (−1, 0, 0) | binary collision of bodies 1, 2 |
| B23 | (½, −√3/2, 0) | binary collision of 2, 3 |
| B13 | (½, √3/2, 0) | binary collision of 1, 3 |
| E3 | (1, 0, 0) | Euler: body 3 in the middle |
| E1 | (−½, √3/2, 0) | Euler: body 1 in the middle |
| E2 | (−½, −√3/2, 0) | Euler: body 2 in the middle |
| L± | (0, 0, ±1) | Lagrange equilateral triangle, ± orientation |

Each Euler point is antipodal to the collision of the other two bodies.

For **unequal masses**, the collision points are still on the equator but
not 120° apart, and L± move off the poles. The code should compute special
points from configurations (e.g. `b_ij` = shape of any configuration with
`q_i = q_j`), never hard-code them.

## 3. From shape (and size) back to a configuration

Given `s ∈ S²` and `I > 0`, we fix the rotation by making `Z1` real and
positive. That leaves one choice, made below; any other orientation is a
rigid rotation of it.

```
|w| = I/2
if s1 > −1:   Z1 = √(|w| (1 + s1)),      Z2 = |w| (s2 − i s3) / Z1
else (B12):   Z1 = 0,                    Z2 = √I
c12 = −m3 Z2 / (M √μ2)
q1 = c12 + (m2/(m1+m2)) Z1/√μ1
q2 = c12 − (m1/(m1+m2)) Z1/√μ1
q3 = (m1 + m2) Z2 / (M √μ2)
```

Round trip shape → configuration → shape is exact to ~1e-16 (checked).

## 4. Initial-condition spaces on the sphere

### 4a. Brake orbits (first)

A brake orbit starts at rest: `v = 0`, so `J = 0` and `E = −U(q) < 0`. The
force function scales as `U(q) = Û(s)/√I`, where `Û(s)` is `U` at `I = 1` (the
shape potential). So at energy `E = −h`:

```
√I = Û(s) / h          (the size is fixed by the shape and the energy)
q  = configuration(s, I),   v = 0
```

- **Parameters:** a point `s` of the sphere, and the energy (by scaling we may
  fix `h = 1`).
- **Domain:** the sphere minus the three collision points, where `Û = ∞`.
- **Symmetry:** reflection `s3 → −s3` maps brake orbits to mirror-image brake
  orbits, so the upper hemisphere suffices (as in Brake to Syzygy, Fig. 5).

This is exactly the domain of the **syzygy map**: integrate until `Δ = 0` (the
equator). That needs events, which are the next integrator milestone.

Checks to build in:
- `E = −h` exactly;
- `J = 0`;
- the start lies on the Hill boundary `U = h`;
- Lagrange `s = (0,0,1)` gives the homothetic collapse to triple collision.
  For equal masses at `h = 1`: `√I = 3`, and collision time
  `T = (π/2) I^{3/4} / √(2Û)` (literature.md §4).

### 4b. Shape plus a direction (later)

Shape `s`, plus a direction on the sphere, plus a size rate, at fixed
energy, with `J = 0`. These are general zero-angular-momentum initial
conditions. The UI would be: click a point, drag a direction. To be written
when we get there. It needs the reduced kinetic energy. From Saari's
decomposition `K = J²/(2I) + |ẇ|²/(2I)` with `w = (r²/2) s`, `r = √I`, `J = 0`:
`K = ṙ²/2 + (r²/8)·|ṡ|²`. This is derived, not yet checked numerically.

---

## 5. Decisions

1. **Convention:** Montgomery's mass-metric Hopf map (above), shown on the
   unit sphere. It is metrically correct and matches the brake/syzygy papers.
   The mass-independent "equilateral coordinates" (L± always at the poles) can be added
   later as a second chart for pictures.
2. **First family:** brake orbits (§4a), with energy normalized to `E = −1`
   by default and adjustable.
3. **View:** a rotatable 3D sphere (three.js) colored by the shape potential
   `Û`, with collision, Euler, and Lagrange points marked and the equator
   drawn. Click to launch a brake orbit. While any orbit runs, its shape curve
   `s(t)` is drawn live on the sphere.
4. **Module:** `src/core/coords/shape.ts` (Jacobi vectors, Hopf map, inverse,
   area, special points, `Û`) and `src/core/ics/brake.ts`, with tests from §1–4.
