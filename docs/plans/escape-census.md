# Escape census: certified escapes, and integrating long enough to trust them

Status: **proposal** (2026-11-17). No code yet. Builds on
`regularization.md` §2 (the first escape map), `deep-syzygy-census.md` and
`two-formulation-trust.md` (the trust protocol we reuse).

Goal: for each free-fall start (x, y), decide **which body escapes for good**,
and when, and record the final state (binary elements, outer speed). Show a
start only when the answer is trusted, as the syzygy census does for letters.

---

## 1. What is wrong with the present escape test

`escapedBody` (in `slop/escape-map.ts` and `slop/census-core.ts`) calls body k
escaped when, at one instant:
- it is far (`R > 5 L0`, `R > 10 r_ij`) and receding (`R·Ṙ > 0`),
- its two-body energy relative to the pair's centre of mass is positive,
- the pair's two-body energy is negative.

These are the right *ingredients*, but none of the inequalities has a margin,
so the test is a snapshot and not a promise. Two things can still bring the
body back:

1. **The energies are not conserved.** The outer and inner two-body energies
   E_out and E_in exchange energy through the tidal term W (§2), of relative
   size (r/R)³. At R = 10 r that is 10⁻³ of the binding energy. A
   near-parabolic escaper has E_out close to 0, so a later exchange can make
   it negative, and it comes back.
2. **Nothing is said about the future of the binary.** The test reads the
   pair's energy now; it does not bound how large the pair can get later.

The episodes you see in the viewer, where a body goes far out and returns,
are mostly **ejections**: E_out < 0 from the start, a long elliptic excursion,
then more interplay. The present test rejects most of those (E_out < 0), but
it does not tell them apart from near-parabolic escapes, and it has no way to
say "this one will certainly not return".

## 2. A certified escape: a forward-invariant region of phase space

Jacobi coordinates for the split (i j) + k:

```
r = q_j − q_i,   R = q_k − (m_i q_i + m_j q_j)/M_ij,
μ_in = m_i m_j / M_ij,   μ_out = m_k M_ij / M,
H = E_in + E_out + W,
E_in  = ½ μ_in |ṙ|² − m_i m_j / |r|,
E_out = ½ μ_out |Ṙ|² − m_k M_ij / |R|.
```

**The tidal term.** With α = m_j/M_ij, β = m_i/M_ij, the bodies of the pair
are at distances |R + α r| and |R − β r| from k. Expanding 1/|R + x| in
Legendre polynomials (|P_n| ≤ 1), the dipole terms cancel (m_i α = m_j β),
and with ε = r/R:

```
|W| ≤ m_k μ_in r² / (R³ (1 − ε)).
```

(m_i α² + m_j β² = μ_in.) Its R-gradient is bounded the same way,
|∇_R W| ≤ c(ε) m_k μ_in r² / R⁴ with c(ε) → 3; the exact constant is to be
pinned down and checked against finite differences.

**The outer body, given a bounded binary.** Suppose that from time t₀ on,
r(t) ≤ r_max and R(t) ≥ R₀, so ε ≤ ε₀ = r_max/R₀. Each body of the pair
attracts k by at most m_k m/(R(1 − ε))², so

```
d²|R|/dt² ≥ R̂·R̈ ≥ −M' / |R|²,    M' = M / (1 − ε₀)².
```

So |R| is pushed outward at least as hard as a radial Kepler problem with
mass M'. If d|R|/dt > 0 and (d|R|/dt)² > 2M'/R₀ at t₀, then
½(d|R|/dt)² − M'/|R| never decreases, and R → ∞ with speed at least
c = √((d|R|/dt)² − 2M'/R₀) > 0. In particular R(t) ≥ R₀ + c (t − t₀).

**The binary, given a receding outer body.** Since dW/dt = ∇_R W·Ṙ + ∇_r W·ṙ
and dE_in/dt = −∇_r W·ṙ, integrating by parts removes the fast inner motion:

```
E_in(t) − E_in(t₀) = −[W]_{t₀}^{t} + ∫ ∇_R W · Ṙ dt.
```

Both terms are bounded by the bounds above:
- |W| ≤ m_k μ_in r_max² / (R₀³(1 − ε₀)),
- ∫ |∇_R W||Ṙ| dt ≤ c(ε₀) m_k μ_in r_max² v_max / (3 c R₀³), using
  R ≥ R₀ + c(t − t₀), where v_max bounds |Ṙ| from energy conservation.

Call their sum δ. While E_in stays within δ of its value at t₀, the binary
is bound and r ≤ r_max := m_i m_j / |E_in(t₀) + δ| (from
E_in ≥ −m_i m_j / r).

**The bootstrap.** If at t₀ the numbers close, i.e.
1. E_in(t₀) + δ < 0, with r_max computed from it,
2. R₀ ≥ ρ r_max (ρ a safety ratio, e.g. 10),
3. d|R|/dt > 0 and (d|R|/dt)² > 2M'/R₀,

then by continuity the hypotheses hold for all t ≥ t₀: **body k escapes, and
i, j stay a bound binary, forever**. This is a sufficient condition; every
term is computable from one state. Each inequality is an open condition, so
it holds with a measurable *margin*, which is what makes it usable on
numerical orbits (§4).

The bounds are crude (the force bound ignores the dipole cancellation, and so
costs O(ε) where the truth is O(ε²)). Crude is fine: it only means a true
escape is certified a little later, at larger R. Only exactly parabolic
escapes (measure zero) are never certified.

Before trusting our constants: compare with the classical sufficient escape
criteria (Standish 1971, Celest. Mech. 4; Yoshida 1972/74; Marchal,
*The Three-Body Problem*, 1990), which are of this form. References to be
checked.

**A test of the certificate itself**, independent of the census: on a few
thousand certified runs, keep integrating until R is 100× its value at
certification and check that d|R|/dt stays positive and E_in negative.
Expect zero violations; any violation means a wrong constant.

## 3. Final motions, and what the map can show

With H < 0 and J = 0 (all free-fall starts), Chazy's classification leaves:
- **hyperbolic–elliptic HE_k**: body k escapes, R ~ t. Almost every start
  we expect.
- **parabolic–elliptic**: R ~ t^{2/3}. Measure zero; never certified.
- **bounded or oscillatory**: e.g. the KAM region around the figure-eight
  (J = 0, linearly stable). These never escape and are never certified.
- triple collision (measure zero; near the vertex (0, √3/2)).

So a start ends in one of:

| outcome | meaning |
|---|---|
| escape k | certified, with margin, while the two runs are trusted (§4) |
| ejection in progress | at the cutoff, far apart with E_out < 0: will return |
| interplay | at the cutoff, no hierarchy |
| untrusted | the runs diverged, disagreed, or failed before certification |

A bounded start looks exactly like "interplay forever". The census can say
"no escape by t", never "never escapes".

## 4. Trust: certified with margin, while the error is known

Same idea as the syzygy census: a qualitative outcome is trusted when the
decision that fixes it is clear by a margin larger than the error estimate.

Two independent formulations at the same tolerance, as in
`two-formulation-trust.md`:
- **P:** switching Levi-Civita (`RegularizedStepper`), 1e-13;
- **Q:** Lemaître (`PhysicalTimeStepper` + `LemaitreThreeBody`), 1e-13.

Compare every Δt. Escape of body k is **trusted** at the first check where
1. both P and Q pass the certificate for the same k;
2. each inequality of §2 holds with a margin at least MARGIN × its difference
   between P and Q (like the gap rule);
3. the runs never diverged before: max |y_P − y_Q| ≤ DIVERGE × size
   throughout.

Why 3 and not just 1: once the runs have diverged they sample essentially
random outcomes, and two random picks from three bodies agree a third of the
time. That is what the old two-tolerance map saw: past t ≈ 40 the escaping
body agreed in 34% of points, i.e. chance. Agreement on the *label* is weak
evidence; agreement of the *state* at certification is strong evidence,
because the certificate is an open condition: the true state is within the
error of the computed one, so it is in the escape region too.

**The record per start:**
- escaping body k, certification time t_c;
- t_last: the last time all three pair distances were below c·L0 (the end of
  the last democratic interplay). This is intrinsic, unlike t_c, which
  depends on the constants; it is the "escape time" to plot;
- the binary's final a and e, and the outer speed at infinity
  v_∞ = √(2 E_out/μ_out) (both converge, and the certificate bounds how much
  they can still change);
- number of ejections before the escape (excursions of R with E_out < 0);
- the syzygy word up to t_last, with its trusted length (ties this census to
  the syzygy one: the word of an escape ends in the binary's ijij…);
- stop reason, error estimate at t_c, the certificate's margin.

The final (E_in, e, v_∞) are what the statistical theories of three-body
disruption predict (Monaghan 1976; Valtonen & Karttunen, *The Three-Body
Problem*, 2006, ch. 7). A trusted census is a direct test of them.

## 5. Running long enough to trust: where the error comes from

**Time is the wrong budget.** Errors grow exponentially only during
democratic interplay. During an ejection the system is nearly a pair of
Kepler problems, and errors grow roughly linearly (phase drift). So what
limits trust is the number and closeness of interplay episodes, not t.

Rough numbers, from the syzygy census: a 1e-10 run's error reaches 1e-3 after
about t ≈ 60, i.e. a growth rate λ ≈ 0.25–0.3 per unit time during
interplay. Each decimal digit of precision buys about ln 10 / λ ≈ 8 units of
interplay. At 1e-13 with a 1e-3 cutoff (10 digits) that is t ≈ 80 of
interplay. Escape times have median ≈ 16 and 90th percentile ≈ 70
(`regularization.md` §2), so **double precision should certify most of the
map, and the tail is out of reach of any double-precision method**. Lifetimes
of three-body systems have a power-law tail (from near-parabolic ejections),
so there is always a tail.

So the setup is:

1. **Stop on an event, not on T_MAX.** Run until certified, untrusted, or a
   step/wall-clock cap. T_MAX becomes a safety net only (e.g. 10⁴).
2. **Near phase: what we have.** P and Q at 1e-13. Both regularize binary
   collisions; neither handles triple collision (points near (0, √3/2) will
   be untrusted, as now).
3. **Far phase: check cost before building anything.** In an ejection to
   apocentre R_apo with a binary of semi-major axis a, the integrator must
   resolve about (R_apo/a)^{3/2} binary orbits. R_apo = 50, a = 0.3: about
   600 orbits, a few times 10⁴ steps, tens of ms. R_apo = 1000: about 10⁵
   orbits, seconds per start. Measure the distribution of R_apo in the pilot
   first. If the tail costs too much, add a **Wisdom–Holman splitting in
   Jacobi coordinates** for the hierarchical phase: Kepler drifts for the
   inner and outer orbits (exact), kicks from W (tiny). It takes steps of a
   fraction of the binary period regardless of R and keeps energy bounded.
   Switch to it when R/r > ~20, back when below ~10.
4. **Round-off over long runs.** Two things to check, both cheap:
   - compensated (Kahan) summation of y ← y + h·Σ b_i k_i and of t in
     DOP853, which matters past ~10⁶ steps;
   - relative precision of the binary: in Cartesian centre-of-mass
     coordinates the binary sits at distance ~R m_k/M from the origin, so its
     separation is a difference of large numbers and loses log₁₀(R/r)
     digits. Switching LC enters the pair chart when ρ < 0.1, so P keeps r in
     relative coordinates; check that Q (Lemaître, built on X_ij) does too.
5. **Error estimate across a long ejection.** |y_P − y_Q| still estimates the
   error, but the size is now R. Use DIVERGE relative to the binary for the
   inner coordinates and relative to R for the outer ones, or the inner phase
   (which decides the next encounter) can drift unnoticed.
6. **Validation sample (about 1%):** a third run, P at 1e-14 with other
   switching thresholds, plus the §2 run-on test. Report contradictions with
   the map. Also log |ΔH| and |ΔJ| (cheap, necessary, not sufficient).
7. **Beyond double.** The starts that end untrusted by divergence are the ones
   only more precision can settle (double-double, ~10–20× slower, ~16 more
   digits ≈ 130 more units of interplay; or Li & Liao's clean numerical
   simulation). A separate project; the census records which starts need it.

## 6. The pilot

About 3,000 random starts (as in `deep-syzygy-census.md` §7), P and Q at
1e-13, run to certification or a 30 s cap. Measure:
- share certified, untrusted, ejection in progress, interplay at the cap;
- how t_c compares to t_last (how late the crude certificate fires);
- cost per start, and the distribution of R_apo in ejections (decides 3 above);
- agreement with the old `escapedBody` test: how often it fired on an orbit
  that later returned (the false escapes you saw);
- the run-on test of §2 on every certified start.

## 7. What gets built (in order, each checked before the next)

1. `src/escape/certificate.ts`: Jacobi coordinates for each split, E_in,
   E_out, the W bounds, and the certificate with its margins. Tests: the
   bounds against direct evaluation on random configurations; certified vs.
   returning hierarchical states built by hand.
2. `slop/escape-core.ts`: one start under §4, P and Q, with the record of §4.
   Replace `escapedBody` in `census-core.ts` with the certificate (after any
   census run in progress finishes).
3. The pilot (§6) and its report.
4. The census run: same batching, resuming and refinement as the syzygy
   census (`refine-census.ts`), with squares refined where the escaping body
   changes; tiles for `slop/census-viewer`.
5. Only if the pilot says so: the Wisdom–Holman far-phase integrator, and
   compensated summation in DOP853.

## 8. Decisions for Steve

1. Is a sufficient (provable, slightly late) certificate what we want, or a
   cheaper heuristic calibrated by the run-on test?
2. "Escape time" to plot: t_last (intrinsic) or t_c?
3. Energy: all starts scaled to one energy, as in the syzygy census?
4. Is the far-phase integrator worth building if the pilot shows a long tail,
   or do we accept "ejection in progress" for that tail?
