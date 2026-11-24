# Global-regularization check (2026-11-23)

Question: how far do our survey runs (switching Levi-Civita, tol 1e-12) differ from the same runs
with the global (Lemaître) regularization, at many random initial conditions of both surveys?

`compare.ts <eight|brake> [--n=100] [--workers=6] [--seed=1] [--returns=…]`: a seeded random
sample of the survey's own initial conditions (all of them, stable and lost); each run twice,
identical but for the equations (same section, stop rules, returns, tolerance). Output
`output/global-check/<problem>.jsonl`: per initial condition, both runs' outcome (how it stopped,
returns reached, time, max relative energy error at returns) and the max section-point difference
over returns 1..k for k = 10, 100, 1000, 3000, 5000, 10000 and over all common returns.

Test (300 returns, 3 each): agreeing outcomes differ by 1e-9 to 3e-6; chaotic lost orbits diverge
(escape at different returns, differences O(1)), as expected.

First run: N = 100 per problem, 6 workers, log in output/global-check.log.

## 1. First run, N = 100 random per problem (2026-11-23)

Eight: 7 stable (the random draw over (0,3]² is mostly lost) — stable tori agree to ≤ 3.5e-5 by
5000 returns; 17/93 lost runs end differently (escape vs near-collision). Brake: 33 stable, median
max|Δ| 4e-6 by 10 000 returns (90 % 1e-5); three stable runs near x ≈ 0.066 agree 1000 returns
then part by 0.006–0.08; one outcome differs ((0.06575, 0.0075): ours escape@751, global stable).
Ours reproduces the survey's outcome in all 200 (deterministic, as it should).

Energy: ours ≈ 2.3e-7 on every stable brake orbit vs global 2e-9. Diagnosed: steady drift, mostly
in Cartesian segments (−1.5e-8 over 700 returns on (0.07725, 0.003) ⇒ ≈ 2e-7 by 10 000; similar
orbits drift alike). Separate from it, the Cartesian energy evaluated right at a close pass jumps
by ~1e-9 and back (tolerance-level error in the Levi-Civita variables, magnified by K/|E| when
converted): not a crossing-state effect. Not a bug; a lower tolerance would shrink it.

## 2. Overnight run (2026-11-23, ≈ 5 h, 6 workers)

`make-jobs.py` → output/global-check/jobs.json, priority order: 200 stable interior eights and 60
stable interior brakes (ours, global, ours at 1e-13), 200 / 150 lost (ours, global), every
boundary brake initial condition (1112), every boundary eight one in Simó's window (3138).
Boundary: on the survey lattice (grid + fine merged), a stable one with a lost 4-neighbor or the
reverse. `compare.ts jobs jobs.json overnight.jsonl` (resumable; stopped after 5 h by a timer).
Also compared: the runs as pictures (occupied 64 × 64 cells in (x′, ẋ′)-type and (y′, ẏ′)-type
views, Jaccard). `analyze.py` → tables, and trust.json: a boundary initial condition is
"trusted" if both methods give the same map pixel (stable/lost; for lost, end within 10 %).

## 3. Overnight results (stopped by the timer at 1526 / 4860 jobs)

No errors; ours reproduces the survey outcome in 1526/1526. Done: all samples, 916/1112 brake
boundary; eight boundary not started (resume with the same command; it skips finished jobs).

- Stable interior, vs global (vs ours at 1e-13 similar or closer): eight 199/200 stay stable,
  max|Δ| median 9.5e-7 by 1000 returns, 2.4e-5 by 5000; brake 60/60, median 4e-8 by 1000,
  4e-6 by 10 000. Pictures (64² cells) median Jaccard 0.999. A few long runs part late (max ~1).
- Lost interior: 0 stable/lost flips in 350; escape vs collision label differs in 42/200 eights;
  end return within a factor 2 in 79 % (eight) / 89 % (brake). End return is chaotic.
- Brake boundary: 111/916 (12 %) flip stable ↔ lost. Among both-stable, ~10 % part by ~0.08
  (vs ~1e-7 typical): sticky orbits. trust.json (same pixel, 10 % end rule): 615 trusted,
  301 untrusted — the 10 % rule is strict; the flips (111) are the real untrusted core.
- Energy: ours 2.3e-7 (brake), 3.7e-8 (eight) vs global 1e-9 / 2e-8; ours is 4–5× faster.
