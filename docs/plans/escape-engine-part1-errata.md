# Errata for `escape-engine-part1.md`

2026-11-23. From an item-by-item verification of the second version against the third review. The
specification is **not** being rewritten again; this list is consulted when each step is built, and each
erratum is settled then, in code and tests. Verdict on the 44 third-review items: 29 handled, 12 partly,
3 with a new problem. The verifier's scratch work is in
`C:\Users\strettel\AppData\Local\Temp\claude\review4-verify`.

Confirmed correct by the verifier: the wedge counts (2,110 / 34,181 / 136,991); both Levi-Civita
conversion branches and the chart equations; the controller's outputs; the evaluation count; the stretch
formulas; ⟨W⟩ and its range; "at most one pair has ρ < 1"; the mirror and rotation statements; all six
reference starts in the wedge; the adaptive Kepler row's criteria (slope 0.995, two-decade ratios 88–112).

## Errors in test rows (step in which they matter)

| # | step | row | erratum |
|---|---|---|---|
| 1 | 3b | 4.3 row 2 | Central differences across the negative real axis straddle the branch cut and fail for a correct implementation. Truth instead: the closed form dz = d**r** · z̄ / (2\|z\|²), in components dz₁ = (z₁ dr_x + z₂ dr_y)/(2\|z\|²), dz₂ = (z₁ dr_y − z₂ dr_x)/(2\|z\|²), in 256-bit; and the derivative parts of (z₁² − z₂², 2 z₁ z₂) return the seeds |
| 2 | 3b | 4.3 row 3 | The last case is impossible (a pair at ρ = 0.05 forces the current pair's ρ ≥ 20). Use: current pair (1,2) with r₁₂ = 1, r₂₃ = 0.05, r₁₃ = 1 → pair (2,3) |
| 3 | 3b | 4.3 row 20 | (9, 361, −20) is not near the rim (ρ_d² = 0.997). Use (9, 443, −256). (9, 255, −441) is at the collision corner (sides 174, 174, 1.0), not merely near the edge; for the edge use (9, 200, −345) |
| 4 | 3b | 4.3 row 8 | The figure-eight values have zero centre of mass and momentum only for equal masses; for UN subtract them first |
| 5 | 3a | 4.3 row 5 | "Side D = Σ m_i m_j (so H = −1)" is false: a rotating Lagrange triangle of side D has H = −Σ m_i m_j / (2D). Use D = ½ Σ m_i m_j, or drop the remark |
| 6 | 3a | 4.4 row 17 | The radial orbit collides at half a period; in the Cartesian chart only its 0.37-period case can run |
| 7 | 3a | 4.4 row 12 | Expected steps: about 59 per period, not 90 (measured 177 accepted, 29 rejected over 3 periods). Literal ranges: accepted in [150, 210], rejected in [10, 60], confirmed once and frozen. Label [consistency] |
| 8 | 3a | 4.4 row 7 | "err = 0.5 after a rejection" cannot detect a missing cap (the step shrinks anyway). Use err = 1e-4 after a rejection → next h = h exactly |
| 9 | 3a | 4.4 row 5 | The truth must be evaluated at the integrator's own final time: n steps of T/n do not sum to T |
| 10 | 3a | 4.4 row 14 | The negative control depends on the seed. Add a deterministic case: 100,000 steps of exactly 1e-3 (measured: compensated 0.09 ulp, naive 5,108 ulp) |
| 11 | 3a | 4.4 row 11 | Observe "49" with a right-hand side that returns NaN for the first 49 attempts, then finite values |
| 12 | 3b | 4.4 row 18 | The last case cannot be executed as written (`step!` applies the chart change itself). Compare with a second run that has charts disabled from that step's start, or use a Kepler case with closed-form truth |
| 13 | 3b | 4.3 row 17 | Drop "\|E_tot − H\| = 0" (tautology). The monitor bound may be unable to detect a stale E_tot; add a negative control (E_tot offset by 1e-3 must exceed the bound) |
| 14 | 4 | 4.5 row 10 | "Not the same" needs a number: differs by more than 1e-3 relative |

## Gaps in the specification

- **Interface (§2).** Add: an integrator over a generic right-hand side (needed by 4.4 rows 10, 11 and a
  test of state summation); pure `to_chart` / `from_chart`; `internals` (w, carries, rejection flag,
  E_tot, monitor, chart state); `last_step` (chart, starting w, h); `e8`; write and read of explicit names.
  State for `run_steps!`: chart selection as in `step!`, no initial-step probe, steps count as accepted and
  are kept for `land`. `reuse` defaults to on. For 256-bit: rounding unit and plain summation.
- **Centre-of-mass check** in `Integrator` needs a tolerance: error if \|Σ m_i q_i\| > 1e-9 M max\|q_i\|,
  or the analogous momentum condition.
- **"Deviations from the source"** (§3.4) is incomplete. Also deviating: err^{1/8} by three square roots;
  non-finite err as a rejection; the leg's initial step as a floor in the step-too-small rule; compensated
  summation; one tolerance for absolute and relative; strict against non-strict inequality in the
  initial-step fallbacks.
- **Order of work (§5).** Step 3a's row list should be: 4.4 rows 1–9, 11, 12, 14, 15, row 10 without its
  restart clause, the Cartesian cases of 16–18; 4.3 rows 5, 7, 14, 16 in `cartesian` mode. Step 3b repeats
  4.3 rows 7, 14, 16 in `rule` mode. 4.5 rows 1 and 3 need σ₁ before `stretch` exists: compute it in the
  test.
- **Rows missing run parameters.** Default where a row is silent: EQ, dbl, mode `rule`. 4.5 row 6: REF,
  EQ and UN, to t = 10, every step end. 4.3 rows 9–13, 15: relative to the largest side at t = 0, with
  Bnd(first run) + Bnd(second run). 4.5 row 4: p₁, p₂ = ±1e-10. 4.1 row 3: the seed and operator
  probabilities (settled in the code: seed 20261123).
- **Labels.** 4.2 row 13, 4.4 rows 12 and 18 (last case) take their truth from the engine: [consistency].
- **Notation.** Still used twice: D (err denominator and Lagrange side), γ, λ, w and **w**. Absent from
  the table: ρ_ij, ρ_in, ρ_out, κ, ω, ς, δ, p₁, p₂, t_land.
- **Unsourced figures.** Four "measured by a reviewer" numbers (4.4 rows 4, 14; 4.5 row 2; 4.6 row 9) are
  from the reviewers' reports but not in the audit record. They are context, not pass conditions.
- **Reference starts.** None of the six is a reduced name, and three lie on one ray. Consider replacing
  (6, 30, −12) and (6, 50, −20).

## Where an independent truth is available and should replace a consistency check

- Derivatives through a Levi-Civita leg (4.5 rows 1, 4; 4.6 row 10): add a two-body case, masses
  (1, 1, 0), forced chart, seeds that change the energy, against 256-bit differences of the Kepler closed
  form. This gives an engine-independent truth for ∇t, `fixed_time` and the derivative of E_tot.
- 4.2 row 11: extend row 10's 256-bit truth to dbl.
- 4.3 rows 8 and 11: also compare with the package integrator's run.

## Not verified by anyone

Double-double behaviour of 4.4 row 15; whether the reference starts make the chart changes 4.3 row 9
requires; whether Γ = 1e3 covers their growth to t = 10. These are found out by running.
