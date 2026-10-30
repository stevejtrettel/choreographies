# Symmetry groups on loop space

How we describe symmetries of periodic N-body loops as data, and the
figure-eight as the worked reference example.

Status: **draft convention.** Check before building on it. The data format
for a symmetry element is **provisional**: Steve isn't sold on it, so revisit
before the symmetry module is built. The math (convention, composition,
figure-eight generators, expected modes) should survive any change of format.

---

## Setting

Planar N-body problem. Positions are complex numbers, `z = x + iy`. A loop is
`x = (x_0, …, x_{N-1})`, each `x_j : R/TZ → C`. Bodies are numbered from 0.

Fourier convention for a single curve:

    q(t) = Σ_{k ∈ Z} c_k e^{ikωt},   ω = 2π/T,   c_k ∈ C.

Since `q` is complex-valued, both positive and negative `k` are needed.

---

## One symmetry element

An element `g` has three parts:

| Part | Data | Meaning |
|---|---|---|
| time | `reverse: boolean`, `shift: rational` | `α(t) = (reverse ? −t : t) + shift·T` |
| space | `reflect: boolean`, `angle: rational` (in turns) | `R(z) = e^{2πi·angle} · (reflect ? z̄ : z)` |
| labels | `perm: number[]` | a permutation of `0..N-1` |

Shifts and angles are **exact rationals** (fractions of a period, fractions of a
full turn), so finiteness and group relations can be checked exactly.

### Convention: what "symmetric under g" means

> A loop `x` is **symmetric under g** iff
> `x_{perm[j]}(α(t)) = R(x_j(t))` for every body `j` and every `t`.

In words: apply the time map, and the body labelled `perm[j]` is at the
image under `R` of where body `j` was.

### Composition

If `x` is symmetric under `g` and `h`, it is symmetric under

    g∘h = (α_g ∘ α_h,  R_g ∘ R_h,  perm_g ∘ perm_h),
    (perm_g ∘ perm_h)[j] = perm_g[perm_h[j]].

Proof: `x_{π_g π_h (j)}(α_g α_h t) = R_g x_{π_h(j)}(α_h t) = R_g R_h x_j(t)`.

Composition is componentwise, so group closure, order, and finiteness can be
computed directly from the generators.

### Effect on Fourier coefficients (single curve)

| Operation | `c_k` becomes |
|---|---|
| `q(t + sT)` | `e^{2πiks} c_k` |
| `q(−t)` | `c_{−k}` |
| `e^{2πia} q` | `e^{2πia} c_k` |
| `conj(q)` | `conj(c_{−k})` |

Reflection makes the operations only **real-linear**, so the symmetric
subspace is computed with coefficients treated as real vectors (Re, Im).

---

## A group = a list of generators

A loop is symmetric under the whole group iff it is symmetric under each
generator. So only generators are needed to compute the symmetric (fixed)
subspace. Optimizers work in reduced coordinates on that subspace.

### Checks to run on any group

- **Masses:** `perm` only exchanges bodies of equal mass.
- **Finite:** closure under composition terminates. Report the order.
- **Action-invariant:** follows from the two checks above, since `R` is
  orthogonal and the time maps preserve `|ẋ|²` and `dt`. This is what makes
  critical points in the symmetric subspace genuine solutions (Palais'
  principle of symmetric criticality).

### Center of mass: a constraint, not a symmetry

Symmetry does **not** put the center of mass at the origin. We always impose
`Σ m_j x_j(t) = 0` as an additional linear constraint, using the same
machinery as for the fixed subspace.

---

## Worked example: the figure-eight

Source: A. Chenciner & R. Montgomery, *A remarkable periodic solution of the
three-body problem in the case of equal masses*, Annals of Math. 152 (2000),
§2 Theorem and §6.

### What the paper states

One curve `q` of period `T`, with bodies (paper numbering 1, 2, 3)

    x_1(t) = q(t + 2T/3),   x_2(t) = q(t + T/3),   x_3(t) = q(t),

and a Klein group `Z/2 × Z/2` with generators

    σ:  q(t + T/2) = S_y q(t),   S_y(x, y) = (−x, y)   (flip across y-axis)
    τ:  q(T/2 − t) = S_x q(t),   S_x(x, y) = (x, −y)   (flip across x-axis)

At `t = 0` the configuration is Euler `E_3`: body 3 is at the origin, at the
crossing point of the eight.

### In our format (bodies 0, 1, 2 = paper's 1, 2, 3)

```
choreography: { time: { reverse: false, shift: 1/3 },
                space: { reflect: false, angle: 0 },
                perm:  [1, 2, 0] }

sigma:        { time: { reverse: false, shift: 1/2 },
                space: { reflect: true,  angle: 1/2 },   // z ↦ −z̄
                perm:  [0, 1, 2] }

tau:          { time: { reverse: true,  shift: 1/2 },
                space: { reflect: true,  angle: 0 },     // z ↦ z̄
                perm:  [1, 0, 2] }
```

Derivations, writing `x_j(t) = q(t + k_j T/3)` with `k = (2, 1, 0)`:

- **choreography:** `x_0(t + T/3) = q(t + T) = x_2(t)`. Likewise
  `x_1(t+T/3) = x_0(t)` and `x_2(t+T/3) = x_1(t)`. That gives
  `x_{perm[j]}(t + T/3) = x_j(t)` with `perm = [1, 2, 0]`.
- **sigma:** `x_j(t + T/2) = q(t + k_j T/3 + T/2) = S_y x_j(t)`. Since T/2 is
  not a multiple of T/3, no relabelling.
- **tau:** `x_j(T/2 − t) = q(T/2 − (t − k_j T/3)) = S_x q(t − k_j T/3)`. That
  gives `x_0(T/2−t) = S_x x_1(t)`, `x_1(T/2−t) = S_x x_0(t)`, and
  `x_2(T/2−t) = S_x x_2(t)`, so `perm = [1, 0, 2]`. Fixed time is `t = T/4`:
  body 2 is at a lobe tip on the x-axis, and bodies 0 and 1 are mirror images,
  which is an isosceles configuration.

### Group

The shifts T/3 and T/2 generate shifts by T/6, giving a cyclic group of order 6.
`tau` reverses time, which doubles it to **D6, order 12**. This matches the
paper's "12 congruent arcs."

### Expected free Fourier modes (test target)

Write the choreography curve as `q(t) = Σ c_k e^{ikωt}`.

- **tau** gives `(−1)^k c_k = conj(c_k)`: `c_k` is real for even `k` and
  imaginary for odd `k`.
- **sigma** gives `(−1)^k c_k = −conj(c_{−k})`. Combined with tau, each pair
  `±k` contributes a **sine** term, to `x` for odd `k` and to `y` for even `k`.
- **center of mass** `Σ_m q(t + mT/3) = 0` gives `c_k = 0` for `3 | k`
  (including `k = 0`).

Result:

    x(t) = Σ a_k sin(kωt),   k odd,  3 ∤ k :  1, 5, 7, 11, 13, …
    y(t) = Σ b_k sin(kωt),   k even, 3 ∤ k :  2, 4, 8, 10, 14, …

That is one real parameter per allowed `k`. Sanity check: `(sin t, ½ sin 2t)`
satisfies sigma and tau.

**Test:** given the three generators above plus the center-of-mass
constraint, the symmetry module must produce exactly this subspace, and the
group closure must have order 12.

Note: the symmetry fixes the orientation, so the eight has its lobes on the
x-axis. The commonly quoted Simó initial conditions are rotated relative to
this.
