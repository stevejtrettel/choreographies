# Data sources: published planar three-body periodic orbits

Found by two literature sweeps on 2026-10-30. Each sample was checked by
integrating with our DOP853 (rtol = atol = 1e-12 to 1e-14). "Closure" is
max |y(T) − y(0)|.

**Relative periodic** means `y(T) = R(θ)·y(0)`, where `R` rotates positions
(about the center of mass) and velocities counterclockwise.

**Imported (2026-10-31)** into `data/ics/` by `slop/import-ics.ts`; the list
is in `data/ics/README.md`. Closures measured by `slop/check-ics.ts`. Corrections
and findings from importing:
- Li, Li & Liao: J = 0 exactly when **m2 = m3** (not m1 = m2).
- Janković et al.: the satellite table runs over Tables 3–6, 99 orbits in all
  (not 25).
- Hristov 2022 (trivial, 180 digits) closes to ≤ 1e-7 only at tolerance 1e-14,
  because the periods are long. At 1e-12 it is ~1e-6.
- Hristov 2024 (nontrivial, 180 digits): only about 26 of 164 close to 1e-6 even
  at 1e-14. Most have close encounters (r_min down to 1e-7) that doubles cannot
  follow.
- Simó: 5 of 345 close to 1e-6 over a full period at tol 1e-14; 47 to 1e-4.
  (The data is good to ~1e-6 and most orbits are unstable.)
- Free fall A1–A5: 59 of 234 close to 1e-6; the rest pass near collisions.

## Choreographies

| Source | Orbits | J | Form | Digits | Where | Fit | Check |
|---|---|---|---|---|---|---|---|
| Hristov et al., arXiv:2210.00594 (2022) | 462 "trivial" (figure-eight satellites, word (abAB)^k); 108 linearly stable | 0 | (vx, vy, T, T*) | 180 | db2.fmi.uni-sofia.bg/3bodychor462/ `datafiles/digits180.txt` | `suvakov` | closure 6e-12 … 8e-8; choreography at T/3 to 1e-12 … 1e-8 |
| Hristov et al., Phys. Part. Nucl. 55 (2024) 495 | 164 nontrivial + 259 trivial; free-group words, stability eigenvalues | 0 | same | 180 | db2.fmi.uni-sofia.bg/3bodychor164/ (`nontriv_180.txt`, `triv_180.txt`, `words_nontriv.txt`, `eig_nt.txt`) | `suvakov` | closure 4e-8, 9e-7; #164 unstable |
| C. Simó, "New families of solutions in N-body problems" (Progr. Math. 201, 2001), via P. Masson | 345 choreographies, period < 30 | **≠ 0** for all but #1 (up to 0.22) | c1…c5: q = (−2c1, 0), (c1, c2), (c1, −c2); v = (0, −2c4), (c3, c4), (−c3, c4); **T = 3·c5**; masses 1/3, G = 1, E = −1/2 | ~16 (effective accuracy ~1e-6) | analyticphysics.com/www/data/simo-initial-conditions.txt | new `simo` kind, or `cartesian` (for unit masses: v·√3, T/√3) | choreography at T/3: median 1.6e-6; #251 fails (near-collision); mostly unstable |
| Wulff & Schebesch, J. Nonlinear Sci. 18 (2008) | 3 rotating (relative) choreographies (Hénon type-III family and a branch) | −6.6 | q1, q2, p1, p2 (inertial momenta), T, ω | 5 | open-access PDF | new rotating kind | 2e-3 (too few digits) |

**Shift direction:** for Simó's orbits, which way the bodies shift at T/3
varies from orbit to orbit (`q_i(T/3) = q_{i±1}(0)`).

**Not usable as data:** Calleja–Doedel–García-Azpeitia (1702.03990) gives no
initial conditions. Šuvakov–Shibayama 2016 is already covered by Hristov.

## Large databases (not only choreographies)

| Source | Orbits | Masses | J | Form | Where | Fit | Check |
|---|---|---|---|---|---|---|---|
| Li, Li, Liao, arXiv:2007.10184 (2021) | 135,445 (13,315 stable) | m3 = 1, m1 ∈ [0.8, 1.1], m2 ∈ [0.7, 1.2] | ≠ 0 unless m2 = m3; truly periodic | r = (x1, 0), (1, 0), (0, 0); v = (0, v1), (0, v2), (0, −(m1v1 + m2v2)/m3); 15 digits; T and S/U flag | github.com/sjtu-liao/three-body `non-hierarchical-3b-supplementary_data.txt` | `collinear-vertical`, or new `li-collinear` {x1, v1, v2} | closure 2e-11 … 1e-7 |
| Liao, Li, Yang, arXiv:2106.11010 (2022) | 29,150 + 35,895 BHH satellites | m3 = 1, m1 up to ~7.2 | large (0.9, 5.5); **relative periodic**, one θ per family (0.3831608876556280; 0.0105056462558377) | same layout, 16 digits, columns m1 m2 m3 x1 v1 v2 T θ | github.com/sjtu-liao/three-body `roadmap/Data/case{1,2}_periodic_orbit.dat` | `li-collinear` + `rotation` θ | relative closure 6e-11 … 1e-10 |
| Li & Liao, arXiv:2008.13550 | 6 in Table I (claimed 598,996; data not public) | m1, m2 < 1, m3 = 1 | ≠ 0, relative | same, 15 digits, with θ, k | paper | as above | 1e-12, 2e-11 |
| Li, Jing, Liao, arXiv:1709.04775 (2018) | 1,349 families | m1 = m2 = 1, m3 ∈ {0.5, …, 10} | 0 | (−1,0), (1,0), (0,0); v, v, −2v/m3; 10 digits | Tables S I–XXIX in the arXiv PDF | `suvakov` made mass-aware: v3 = −(m1+m2)v/m3 | 5e-10 … 5e-8 |
| Li & Liao, arXiv:1805.07980 (rest) | 175 more free-fall orbits | (1,0.8,0.6): 69; (1,0.8,0.4): 44; (1,0.8,0.2): 32; (0.6,0.8,1): 30 | 0 | free fall, 10 digits | arXiv PDF, Tables A2 (end) to A5 | `free-fall` | 4e-8 … 3e-7 |
| Hristov et al., Sofia databases | 821 figure-eight satellites (150 digits); 123 orbits with words (150); 12,431 Euler (+421,562 at 60 digits); 971 linearly stable (100, with eigenvalues); 24,582 free fall (80); 4,860 centrally symmetric (100) | equal | 0 | (vx, vy, T, T*) or (x, y, T, T*) | db2.fmi.uni-sofia.bg/{3body821, 3body123, 3bodyeuler, 3bodystab971, 3bodyfree, 3bodysym4860} | `suvakov`, `free-fall` | stab971 / 123: 5e-13 … 8e-12. Free-fall #1/#2: 7e-2 / 1e-4, because near-collision orbits don't close in doubles despite the digits |
| Janković, Dmitrašinović, Šuvakov, CPC 250 (2020) 107052 | 99 retrograde BHH satellites (Tables 3–6); 3 semichoreographies (Table 2) | equal | ≠ 0; relative; θ not given | (L, a, c), 12 digits: x = (a/√2 + 1/√6, −a/√2 + 1/√6, −2/√6), ẏ = (c/√2 + d/√6, −c/√2 + d/√6, −2d/√6), d = L − ac | scl.rs/papers/MJankovic_2020_CPC.pdf | new `jacobi-collinear`, with θ fitted | 7e-9, 4e-8 (θ fitted) |

Notes:
- **Janković–Dmitrašinović–Šuvakov Table 2:** the printed mapping from
  parameters to state is inconsistent with the paper's own L. The consistent
  reading is velocities (0, B), (0, −B−C), (0, C).
- **Janković & Dmitrašinović PRL 2016** gives no initial conditions.
- **Šuvakov's gallery website is down**; Wayback snapshots survive.

## Implications

- Many of these are **relative periodic orbits** (they return rotated by θ),
  like Alex's Orbit. Our viewer needs an optional `rotation` θ, either drawn
  in a co-rotating frame or restarted with the rotation applied.
- **New entry kinds** that would cover most of this:
  - `li-collinear` {x1, v1, v2} (+ optional θ);
  - `simo` {c1…c4};
  - `jacobi-collinear` {L, a, c};
  - a mass-aware `suvakov`.
- **Newton refinement** (see the Poincaré-map plan) would most improve:
  - Simó's 345 (accuracy ~1e-6, unstable, the only J ≠ 0 choreographies);
  - anything with 10 digits.

  Hristov's 180-digit values are the ground truth for testing the refiner.
