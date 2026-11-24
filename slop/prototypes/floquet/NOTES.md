# Floquet multipliers (prototype)

Status: **slop prototype** (2026-11-19). Not in `src/`, not tested. Nothing imports it.

Files:
- `variational.ts`: Cartesian and Lemaître variational systems, monodromy, deck maps, trace test.
- `check.ts`: the checks below (`node slop/prototypes/floquet/check.ts [1 2 3 4]`).
- `converge.ts`: tolerance study for the two stable 3–4–2 orbits.
- `ivan.ts` + `ivan-342.json`: Ivan Hristov's two stable orbits (100-digit ICs), checked with our code (§7).

## 1. What we want

Linear stability of a periodic orbit y(t) with period T. The **monodromy** M = Dφ_T(y₀)
says where a small nudge δ at the start ends up after one period: δ ↦ M δ. Its
eigenvalues are the **Floquet multipliers**.

For the planar three-body problem, many multipliers are exactly 1 for structural
reasons (they're "trivial"):
- center of mass: 4 in Cartesian, none in the Lemaître coordinates (which already
  sit in the center-of-mass frame);
- moving along the orbit, and changing the energy: 2;
- rotating the orbit, and changing the angular momentum: 2.

What's left is **two pairs (λ, 1/λ)**, since the flow is symplectic. A pair is
*stable* when it's on the unit circle, λ = e^{±2πiν}. The orbit is **linearly stable
when both pairs are**. Then ν₁, ν₂ are the rotation numbers of nearby motion: the extra
frequencies of the KAM tori around the orbit, in Rick's picture.

## 2. How (decisions and why)

**Trace test (Kapela–Simó), not an eigenvalue solver.** Write T = λ + 1/λ for each pair.
With n trivial multipliers:
- tr M = n + T₁ + T₂;
- tr M² = n + (T₁² − 2) + (T₂² − 2).

So T₁ + T₂ and T₁² + T₂² are known, and T₁, T₂ are the roots of a quadratic.
- A pair is on the unit circle ⇔ its T is real with |T| < 2, and then ν = arccos(T/2)/2π.
- T real and |T| > 2: a real unstable pair, with |λ| = (|T| + √(T² − 4))/2.
- T complex: a "Krein quartet", four multipliers off the circle, unstable.

Why traces: the trivial 1s come in Jordan blocks, and numerically a Jordan block's
eigenvalues split like √(error), which "may lead to ludicrous results" (Rotating
Eights). Traces don't care: the trace is the exact sum of the eigenvalues, so it's
continuous in M.

**Cartesian variational equations** (`CartesianVariational`): state [y | Φ], with
- Φ′ = [[0, I], [H, 0]] Φ;
- H = ∂a/∂q, exact: each pair contributes m_j (I/r³ − 3ddᵀ/r⁵).

Fine away from collisions; useless near them. Used only as an independent check.

**Lemaître variational equations** (`LemaitreVariational`). These are needed because the
3–4–2 orbits pass within 10⁻⁵ of collisions.
- The Lemaître system (`src/regularize/lemaitre.ts`) is one polynomial vector field in a
  fictitious time s, smooth through every binary collision, with 8 phase coordinates
  (x, ξ ∈ ℂ²) plus t. It's Hamiltonian (Lemaître's map is a cotangent lift, plus the
  Moeckel–Montgomery time change on K = 0), so the 8 × 8 monodromy is symplectic.
- Its nontrivial multipliers are the physical ones: the 16-fold cover is a local
  diffeomorphism, and the time change (t ↔ s) only touches the trivial pair along the flow.
- **Jacobian by central differences of the vector field** (not of the flow!), with step
  6e-6 times the size of the x or ξ block. The field is a polynomial evaluated exactly, so
  the error is about h² + ε/h ≈ 10⁻¹⁰. Exact derivatives are possible later if needed.
- The variational components are kept out of the error norm (`errorDimension = 9`).
- We land at the physical period T with `landAtTime` (`src/regularize/physical-time.ts`).

**Lifts / deck maps.** Each physical state has 16 lifts (x, ξ). After one period the
lifted orbit may return to a different lift: w(T) = σ w(0), with σ a "deck map".
- The deck maps are (x, ξ) ↦ (Lx, Lξ), with L = diag(a, b) or antidiag(a, b),
  a, b ∈ {±1, ±i}.
- Why: if Φ(Lx) = Φ(x) for the covering map Φ, then ξ = (DΦ)*P transforms by L^{−*},
  and L^{−*} = L for these unitary L.
- The code doesn't trust the derivation: it tests all 32 candidates against
  `toCartesian` and keeps the ones that fix the Cartesian state. **It finds exactly 16
  every time**, as predicted.
- Then M = σ⁻¹ Φ.

**Built-in sanity checks**, printed for every orbit:
- *closure*: |w(T) − σ w(0)|;
- *flow check*: ‖M f − f‖/‖f‖ for the vector field f at the start (f must be fixed by M);
- *symplectic defect* (Cartesian only): max |MᵀΩM − Ω|, Ω = [[0, m], [−m, 0]].

## 3. Checks (2026-11-19)

**1. Figure-eight** (T = 2π; Hristov 2022: ν₁ = 0.298092529004750, ν₂ = 0.008422724708131).

| method | ν₂ | ν₁ | closure | flow check |
|---|---|---|---|---|
| Cartesian | 0.008422724000 | 0.298092529005 | 4e-12 | 6e-11 (symplectic defect 1e-10) |
| Lemaître | 0.008422734949 | 0.298092528915 | 4e-13 | 3e-9 |

Both say stable. Cartesian matches ν₁ to 12 digits. Lemaître's ν₂ is off by 1e-8: ν₂ is
near 0, where ν is most sensitive to T (T = 2 cos 2πν is flat there).

**2. Li–Liao F1 (1, 0.8, 0.8)**, refined by `refineBrakeOrbit`, period 2τ, no close passes.

| method | T₁ | T₂ |
|---|---|---|
| Cartesian | 23239.93528 | −1.8318827519 |
| Lemaître | 23239.93511 | −1.8318828177 |

Agreement to about 1e-8 relative. Verdict: unstable (one real pair, |λ| ≈ 2.3e4; the
other pair is on the circle).

## 4. Results: the 3–4–2 orbits (2026-11-19)

Energy E = −M^{5/3}/2 (times in mean crossing times). Orbits from `slop/brake-search.ts`
(`output/brake-search/orbits.json`); "rest" = rest→rest (period 2τ), "mirror" = rest →
mirror-symmetric line crossing (period 4τ).

**Progenitor** (x = 0.07700356293284, y = 0, period 1.77894476749): **linearly stable**,
T = 1.79316205, −0.73196972; ν = 0.0730216, 0.3096339. Stable to 1e-8 in T over
tolerances 1e-11 … 1e-14. This confirms Ivan's "linearly stable progenitor".

**Off-axis orbits:**

| k | start (x, y) | kind | period | in island | T₁, T₂ | verdict |
|---|---|---|---|---|---|---|
| 1 | (0.0612207523, 0.0531601119) | mirror | 7.115 | ? | 138.7, 0.9994 | unstable |
| 3 | (0.0712112109, 0.0235390189) | mirror | 21.35 | no | complex | unstable (quartet) |
| 4 | (0.0630697008, 0.0464330961) | mirror | 28.46 | no | 15778, −1.368 | unstable |
| 4 | (0.0795923199, 0.0402224161) | mirror | 28.46 | no | 10.94, 1.308 | unstable |
| 7 | (0.0824864153, 0.0243638824) | rest | 24.91 | yes/no | 3.295, 2.228 | unstable |
| 8 | (0.0835687232, 0.0048308525) | mirror | 56.93 | yes | 2.343, 2.179 | unstable (mildly) |
| 8 | (0.0693232068, 0.0107904981) | mirror | 56.93 | yes | 2.141, 1.513 | unstable (mildly) |
| 10 | (0.0840381559, 0.0213281748) | mirror | 71.16 | no | 57.35, 2.342 | unstable |
| 10 | (0.0734935890, 0.0306491053) | mirror | 71.16 | no | 60.79, 1.683 | unstable |
| 11 | (0.0738730803, 0.0469806700) | mirror | 78.27 | no | 1.4e7, 84.7 | unstable (numbers unreliable: closure 5e-5) |
| 11 | (0.0832267514, 0.0079800856) | rest | 39.14 | yes/yes | 2.411, 1.895 | unstable (mildly) |
| 11 | (0.0758282796, 0.0318962486) | mirror | 78.27 | yes | 8.653, 2.132 | unstable |
| **11** | **(0.0778358286, 0.0260857300)** | **mirror** | **78.27** | **yes** | **1.99997, −0.34187** | **stable**, ν = 0.000926, 0.277339 |
| 12 | (0.0854936575, 0.0128199706) | mirror | 85.39 | no | 216501, 9.254 | unstable |

**The one stable off-axis orbit is fragile.** T₁ = 1.999966 is only 3.4e-5 below 2. Over
tolerances 1e-11 … 1e-14, T₁ moves by about 6e-6 (1.999960 … 1.999966) and stays below 2.
So the verdict holds with a margin of about 6×. A multiplier pair that close to 1 also
suggests the orbit is near a bifurcation (a family of orbits nearby).

**Pattern.** The island's periodic orbits have T close to 2 (2.14, 2.18, 2.34, 2.41, …).
That's what Poincaré–Birkhoff predicts near an elliptic orbit: on each resonance,
periodic orbits come in pairs, one mildly hyperbolic and one elliptic. Our search
probably finds more of the hyperbolic partners, because they show up as cleaner dips.

## 5. Caveats and open questions

- **Precision.** The Lemaître Jacobian is a finite difference (about 1e-10). Long, unstable
  orbits lose digits like |λ| (see the closure column). Verdicts with |T| near 2 need
  more care, e.g. exact derivatives, or the double-double mode noted in
  `docs/plans/literature.md`.
- **Is T₁ ≈ 2 for the stable orbit genuinely near 1, or a numerical artifact of a trivial
  multiplier leaking in?** The flow check (1.7e-5) bounds how well the trivial structure
  is resolved on that orbit. Worth an independent check (e.g. finite differences of the
  return map on Rick's İ = 0 section, which removes the trivial multipliers by construction).
- *(Answered 2026-11-20, `section/NOTES.md`: ν₂ = 0.3096 is the in-line mode, ν₁ = 0.0730 the
  transverse one.)* The progenitor's ν = 0.0730 and 0.3096: which is the in-line (collinear) mode and which
  is the transverse one? A collinear-only computation would tell. This matters for
  understanding the island's shape.
- Mirror orbits are periodic with period 4τ in the plane, and with 2τ "up to mirroring".
  Stability is the same either way (M over 4τ is the square of the mirrored half), but the
  ν reported are for the full 4τ.

## 6. Next (as of 2026-11-19; see §7 for what changed)

- The independent check of the fragile stable orbit (above).
- Decide what gets promoted to `src/` (probably `CartesianVariational` with tests against
  the figure-eight; the Lemaître version once the Jacobian is exact).
- Use the progenitor's ν₁, ν₂ to predict the frequencies of the quasiperiodic orbits in
  the island, and look for them (Rick's İ = 0 section).

## 7. Ivan's two stable orbits (2026-11-20)

Ivan sent (x, y, T/2, T*) with 100 digits for two linearly stable, collisionless orbits in
the white patch (`ivan-342.json`; we call them H1, H2). His conventions are ours: m₁ = 3 at
(−½, 0), m₂ = 4 at (½, 0), m₃ = 2 at (x, y), at rest, G = 1; T/2 in those units, T* in
crossing times τ = G^{1/2} M^{5/2} / (2|E|)^{3/2} (our formula). He also uses an average
size d = G Σ m_i m_j / |E|. His closures: < 1e-24 over 2000 periods (128-bit, Taylor order 44).

`node slop/prototypes/floquet/ivan.ts [--periods=1000]`:

| | H1 | H2 |
|---|---|---|
| start (x, y) | (0.0773074666, 0.0142902207) | (0.0855411271, 0.0027112973) |
| T* (crossing times) | 24.9052274275 | 28.4631049644 |
| units: 2(T/2)/τ − T* | 4e-15 | 4e-15 |
| at T*/2 | rest (K/\|E\| 1e-19) at the **mirror image** (x, −y) of the start | rest at (0.0662164867, 0.0103622856) |
| Newton from his start | moves ~1e-12 in (x, y), 2e-10 in T*/2 | ~1e-12, 3e-10 |
| closest approach (±½ units) | 3.127e-8 (Ivan 3.127e-8) | 1.893e-7 (Ivan 1.894e-7) |
| closure after 1, 10, 100, 1000 periods | 3.0e-9, 3.0e-7, 3.0e-5, 3.0e-3 | 4.2e-9, 4.2e-7, 4.2e-5, 4.2e-3 |
| T₁, T₂ (tol 1e-12 … 1e-14) | 1.99999497 ± 3e-8, −1.99349577 | 1.9392396 ± 2e-7, −1.0242314 |
| verdict | **STABLE**, ν = 0.000357, 0.487161 | **STABLE**, ν = 0.039331, 0.335569 |

- Both confirmed linearly stable, robustly (T₁ of H1 is 5e-6 below 2, but varies only 3e-8).
- Closure grows like (periods)²: the period error from integration error accumulates, so
  the phase drifts. Expected for a neutrally stable orbit in double precision.
- **Closest approach bug (fixed).** Measuring at step ends, or at even samples in t, missed
  the close passes by 8–9×: in a Levi-Civita step a close pass takes a tiny fraction of the
  step's physical time. Now: sample each step, then ternary-search around the best sample.
  The same fix is in `slop/brake-search.ts`; its old "closest" column was too large.

**Why our search missed them, and the fix.** `slop/brake-search.ts` wrote the other end
(x′, y′) mirrored to y′ ≥ 0, so H1's end (x, −y) looked like its own start and was dropped
as "a whole period". A **third symmetry class**: rest at τ at the mirror image of the start
(period 2τ). Now y′ keeps its sign. With the fix (best 6 dips per k) the search finds H1 and
three more orbits of this class; H2 needed `--best=20` (found from its other end, the rest at
(0.0662, 0.0104)). Newton occasionally lands on a start with y < 0 (a mirror image): the
dedupe now mirrors starts too.

**Stable orbits found so far** (`--best=20`: 47 distinct orbits off the axis, through 12 returns; all others unstable; full list in
`output/brake-search/floquet-best20.txt`):
- the progenitor (period τ0 = 1.77894476749);
- H1 = our k = 7 rest orbit;
- H2 = our k = 8 rest orbit (found from the other end);
- our k = 11 mirror orbit (0.0778358286, 0.0260857300), not among Ivan's.

**Resonances (a hypothesis).** Every period is ≈ a whole number of progenitor periods:
H1 = 14.0000004 τ0, H2 = 15.9999936 τ0 (the search looks near kτ0, but Ivan's orbits are
independent). Read as rotation numbers about the progenitor: H1 ↔ 1/14 = 0.0714 (progenitor
ν₁ = 0.0730), H2 ↔ 5/16 = 0.3125 (ν₂ = 0.3096). So H1 and H2 may be resonant
(Poincaré–Birkhoff) orbits of the progenitor's two modes, each paired with a mildly
unstable orbit of the same period (e.g. H1 with the k = 7 rest orbit at (0.0825, 0.0244),
T = 3.29, 2.23). Not checked.
