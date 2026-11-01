# Switching binary regularization (three bodies)

Status: **in progress** (agreed 2026-10-31). Steps 1–3 and 5 done 2026-10-31. Builds on `src/regularize/`
(Levi-Civita for Kepler and for one pair of three bodies) and on the
`Stepper` interface (decisions/2026-10-30-integrator-interface.md).

## The picture

There are four charts for the three-body state, and we integrate in exactly
one at a time:

| chart | state | independent variable | used when |
|---|---|---|---|
| Cartesian | [q \| v] (12) | t | all pairs well apart |
| LC(i–j), for 1–2, 1–3, 2–3 | [z, z′, R, V, t] (9) | s, with dt = r_ij ds | pair i–j is close and dominant |

After each accepted step we choose the chart again. If it changes, we convert
the state (an exact change of variables) and restart the inner stepper.

## Decisions

1. **Use the total energy E, not the pair energy h, as the parameter.** E is
   fixed when we enter an LC chart, and h is computed from it:
   `m_pair h = E − ½ m_out |V|² + m_i m_k / r_ik + m_j m_k / r_jk`.
   Every term is smooth at the pair's collision. Along the flow this h obeys
   h′ = q′ · F exactly (the 1/r terms' derivatives cancel against R̈), so
   this is the earlier system with h removed from the state. The invariant
   2|z′|² − h|z|² = μ is the check. This is the same structure as the
   Poincaré form K = r_ij (H − E), and as the global Moeckel–Montgomery
   version.
2. **The switching integrator is a `Stepper` in physical time.**
   - Its `y` is the Cartesian state, and `t` is physical time.
   - `interpolate(t)` inside an LC step finds s with t(s) = t (t increases
     with s), then converts to Cartesian.
   - `step(tLimit)` lands on physical times. It uses the same root, then
     rewinds and steps again (rule 8).
   - All the drivers (`traceTo`, `sampleAt`, `EventLocator`) and `LiveOrbit`
     work unchanged.
3. **Switch at the ends of accepted steps.** The change of variables is exact
   anywhere. All that matters is switching early enough, which the
   thresholds take care of.
4. **Criterion: ρ = r_ij / min(r_ik, r_jk) for the closest pair, with
   hysteresis.**
   - Enter LC(i–j) when ρ < ρ_in; leave when ρ > ρ_out.
   - Start with ρ_in = 0.1 and ρ_out = 0.2, then tune on the benchmark.
   - The tidal ratio γ ≈ 2ρ³ m_k/μ measures the same thing, and is shown in
     readouts.
   - With no dominant pair (triple encounters) we stay Cartesian. Triple
     collision can't be regularized anyway.
5. **Scope: three bodies, any pair.** One class with `pair: [i, j]`. N > 3
   (several binaries at once) is out of scope.

## Steps

1. `LeviCivitaPair({ masses, pair, energy })`, an `OdeSystem` in the E-form.
   It replaces `LeviCivitaThreeBody`; the regularization demo moves to it
   unchanged.
   - Tests for each pair:
     - the round trip, with h = the pair's Kepler energy;
     - figure-eight agreement with plain DOP853;
     - a head-on collision of that pair, passing through.
2. `chooseChart(y, current)`, a pure function.
   - Tests: the thresholds, hysteresis, and triple encounters.
3. `RegularizedStepper implements Stepper`.
   - Tests:
     - agreement with plain DOP853;
     - head-on collisions of every pair;
     - `interpolate` and `step(tLimit)` in t;
     - E conserved across switches;
     - a forward-then-backward run returns to the start;
     - the number of switches, with no flipping back and forth.
4. Validation (slop):
   - the 8 Li–Liao Table A1 orbits that fail in doubles;
   - the Pythagorean problem (closest approach ≈ 4e-4 at t ≈ 15.83, then
     the escape);
   - rerunning the benchmark in regularization.md §2.
5. Demo: a "regularize" option on the free-fall page through `LiveOrbit`.
   - a badge with the current chart;
   - a line linking the regularized pair;
   - step dots colored by chart;
   - a log of the switches.
6. Decision record. Update regularization.md (now "deferred").

## Measured (step 3)

On the Pythagorean problem (masses 3, 4, 5), at tol 1e-13:
- **Steps:** 433 vs 905 for plain DOP853 to t = 10, and 2838 vs 8294 to t = 70.
- **Energy error:** at t = 20, just past the closest approach at t ≈ 15.83,
  3.5e-11 vs 1.2e-8.
- **Charts:** 49 switches by t = 70, using pairs 2–3 and 1–3. The bodies
  spend 14 of the 70 time units in LC.
- **No flipping back and forth:** the shortest LC leg is 9 steps, and the
  shortest Cartesian leg is 46.
- **Agreement:** positions agree with plain to 1e-10 at t = 10. The runs
  diverge later because the problem is chaotic.
- **Velocities near pericenter** are sensitive to phase. A time error of
  ~1e-12 becomes ~1e-7 in velocity, even between two references at 3e-15,
  so tests compare positions there.
