# Numerics test 2: the carried derivatives (the stretch)

Draft 2026-12-07, to be settled with Steve before anything is built (numerics-plan.md, claim 2).

## What is claimed

Every run carries ∂/∂u and ∂/∂v of the state as ForwardDiff dual numbers, through the Levi-Civita charts (the chart
maps and equations are generic in the number type), and `fix_time!` turns the chart's fixed-τ derivatives into
fixed-time ones (∇y − ẏ ∇t). From J (6 × 2, positions against (u, v)) the runner takes σ₁ ≥ σ₂ (divided by the
triangle's size) and the sideways stretch (J with the component along the velocity removed). Used for: the stretch
limit (largest σ₁ seen, 1e10), the picture fading (P = spacing × sideways stretch at the end).

To show: the carried J equals the true derivative of the computed flow at fixed time, to an accuracy we state, over
the conditions the pictures meet, up to stretch 1e10. And how that accuracy depends on the stretch (audit A5).

## What exists

derivative_gate.txt (2026-11-23): one start, 5 chart legs, end times 6.5 and 10, largest derivative 7; against
central differences of Double64 runs (steps 2⁻²³, 2⁻²⁴): Float64 Vern9 error 1.1e-11 / 1.9e-11; without the
fixed-time correction 0.4 / 0.13. Precise, but one start at small stretch.

## Design questions (to settle)

1. **The truth.** Recommended: two levels. (A) the same run in Double64 carrying derivatives: cheap enough for every
   start, isolates Float64 rounding and integration error. (B) for a subset, central differences of Double64 runs
   without derivatives, to show (A) is itself right (this is what checks the AD and the fixed-time correction
   independently). Step δ: at stretch S the flow is linear only over δ·S ≪ 1, so δ must shrink with S; Double64's
   ~1e-32 rounding allows δ down to ~1e-14 with ~1e-18 relative rounding error. Choose δ per start from a step-halving
   pair (as the gate did) and report the pair's disagreement as the truth's error.
2. **Where J is compared.** At the run's end (what the picture uses), and at checkpoints along the run: inside a chart
   (where the fixed-time correction acts), right after chart entries and exits, and at the step where σ₁ is largest.
3. **The sample.** Stratified, not uniform (uniform starts give few at large stretch): by largest stretch in decades
   1 .. 1e10 (and a band just above, 1e10 .. 1e12, to see the edge); by number of chart legs (0, few, many); by
   closest approach; at the audit's special places (rim, centre, Euler points, wedge edges, A5). Masses: equal and
   2:3:4 at least (the island's); maybe 1:2:4. Size: ~50 per stretch decade per mass ratio for (A) (~1,000 starts),
   ~10 per decade for (B).
4. **What is measured.** Relative error of J (Frobenius), and of σ₁, σ₂ and the sideways stretch separately (σ₂ is
   formed from 2 × 2 minors for accuracy; check that claim too); against the stretch, to fit the error model
   (error ≈ c × tol × S, or with an additive part, A5).
5. **Pass marks.** To decide. Proposal: (B) agrees with (A) to the truth's own error; Float64 against (A): relative
   error of σ₁ below 1e-2 up to S = 1e10 (enough for the limit and the fading, both on log scales), with the error
   model stated.
6. **Output.** Every start's numbers saved (one line per start and checkpoint), a summary table and a figure (error
   against stretch). Script under slop/numerics/; results recorded here and in numerics-plan.md.

## Cost (to measure in a pilot)

Double64 is ~10x Float64 (stretch-limit study: 2,110 starts, 51 s against 558 s); with derivatives perhaps 2-3x more.
~1,000 starts (A) plus ~200 × 5 runs (B): of order an hour on 8 threads. Pilot first: 20 starts, timed by stretch band.
