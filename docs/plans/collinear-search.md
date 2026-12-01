# Plan: a clean search for collinear brake orbits over all masses (2026-11-25)

**Goal.** For every mass triple: the collinear brake orbits (all three bodies at rest on a line,
then periodic), organized into families, each with its exact linear stability, split into
**along the line** and **off the line**. Off-the-line stability is the planar question that
decides whether an island like 3:4:2's can exist around the orbit. Output: a catalogue and maps
of the mass triangle, checked against the literature. Then, for the stable masses, decay maps and
the Newton shotgun (`slop/prototypes/periodic-newton/`).

**Why.** The 3:4:2 island sits around one collinear brake orbit, P, and almost every island orbit
winds around it (half period = k × P's). Islands should exist wherever such an orbit is stable
off the line.

## What is known

- **The rectilinear (Schubart) orbit exists for all masses**: the middle body collides with
  each outer body in turn (Hénon, extending Schubart's equal-mass orbit; topological proof by
  Moeckel; analytic for equal outer masses by Venturelli and Moeckel).
- **Hénon, "Stability of interplay motions"** (Celest. Mech., 1977): the planar stability of this
  orbit over the whole triangular mass diagram. **The stable domains cover nearly half the
  diagram.** A companion paper does three-dimensional stability for all masses. → *Our main
  benchmark. We need the paper's figure.*
- **Hénon 1976**, equal masses: the family of planar orbits starting from Schubart's; its
  "interplay" end is stable. → *Our nudge test calls the equal-mass Schubart orbit unstable in the
  plane (late growth ~19 per period). Check this against Hénon before trusting anything else.*
- **Hietarinta & Mikkola 1993** ("Chaos in the one-dimensional gravitational three-body
  problem", chao-dyn/9304001): along-the-line stability of Schubart's orbit for arbitrary masses,
  and the collinear Poincaré section (at binary collisions). → *Benchmark for along-the-line
  stability.*
- **Free fall, equal masses** (Hristov et al. 2023–24): about 12 400 distinct periodic orbits; only 7
  linearly stable, all of them old ones. Unequal masses: nothing found yet, apart from 3:4:2.

## What we have (prototype, `slop/prototypes/mass-survey/`)

- `collinear.ts`: every collinear brake orbit for given masses. It scans x for sign changes of
  f(x) = ẋ′ at the first **major** return (peak of I with I > 0.6 I(0)), then refines by secant.
  Checks: P at 3:4:2 to 14 digits; the equal-mass zeros come in ± pairs. 3:4:2 has 11 distinct
  collinear brake orbits.
- `survey.ts`: a 0.02 grid over the triangle, with the 8-direction nudge test. **Exploratory
  only**: the stability is mixed (along and off the line together), the 0.6 threshold is a
  heuristic, and nothing is checked against the literature yet.

## Design decisions

**D1. Masses.** m1 + m2 + m3 = 1, with C (m3) the middle body. Every choice of middle body is a
different point of the triangle. Swapping m1 ↔ m2 mirrors x → −x, so compute m1 ≤ m2 and draw the
whole triangle. Draw it the way Hénon's diagram is drawn, so the two can be compared directly.

**D2. The equation, and the peak-counting problem.** A brake orbit = a rest start x that reaches
rest again. Today: "at rest at the first major peak of I". Counting peaks is the weak point: extra
small peaks of I are born and die (one appears next to the equal-mass Schubart orbit), and that
makes f jump. Two clean options:
- (a) **Continuation instead of counting.** Scan only to seed; then follow each orbit's own
  return peak continuously as x and the masses change (Newton from the neighbour, the peak picked
  as the one nearest the predicted time). No threshold, no counting.
- (b) **The collision section** (Hietarinta–Mikkola): returns are binary collisions of the
  middle body. A smooth 2D area-preserving map; brake orbits are its symmetric periodic points.
  It is the literature's standard, and along-the-line stability is the 2×2 Jacobian. Costs new code:
  a collision event in Levi-Civita coordinates.

  *Recommendation:* (a) for the search, since it keeps our x coordinate and links straight to
  the island machinery. Use (b) only as a cross-check if (a) and the literature disagree.

**D3. Stability: exact, split.** Use the variational equations through the regularized
collisions: the `floquet/` prototype already does Lemaître regularization and the trace test.
By the line's symmetry the monodromy splits into an along-the-line block and an off-the-line
block. Report both traces (stable: |trace| < 2). The nudge test stays as a quick cross-check only.

**D4. Families.** Label orbits by continuation across the mass grid, not by separate scans. A
family ends where two orbits meet and annihilate (a fold: f′(x) → 0, Newton fails). Stability
changes where a trace crosses ±2. Both are exactly where a scan grid is least reliable, so
continuation also gives clean boundaries.

**D5. Grid.** Start at h = 0.02 (≈ 600 triples with m1 ≤ m2), refined near boundaries.
Leave out the edges for now: a mass below h, and |x| > 0.49 (C starting at a collision).

**D6. Trust checks.** Newton residual ≤ 1e-12; tol 1e-12 against 1e-13; switching
Levi-Civita against Lemaître; the scan's orbit count unchanged for threshold 0.4 … 0.8; the
along-the-line and off-the-line traces from the variational equations against the nudge test.

## Phases

1. **Formulation and trust** (short).
   - Exact split stability (floquet) for P and for the equal-mass Schubart orbit.
   - Get Hénon 1977 (the mass diagram) and Hietarinta–Mikkola; settle the equal-mass question.
   - Threshold sweep; switching against Lemaître.
   - Exit: P stable both ways; equal masses agree with Hénon.
2. **The Schubart family over the whole triangle**, by continuation from equal masses. Outputs:
   x_rest(m), period(m), both traces; maps of the triangle. Exit: the off-the-line map matches
   Hénon's diagram, and the along-the-line map matches Hietarinta–Mikkola.
3. **The other collinear brake orbits.** Seed from scans on a coarse grid, then continue each
   family. Same maps, per family.
4. **Island candidates.** Masses where an orbit is stable both ways with margin (traces well
   inside ±2). Then a decay map around (x_rest, 0) to measure the island, and the shotgun where
   the island is big enough.

## Questions for Steve

1. D2: continuation (recommended) or the collision section?
2. Scope: the Schubart family first, then the others (recommended), or all at once?
3. Is reproducing Hénon's 1977 diagram the bar for "legitimate"? (Someone has to get the paper.)

Sources: [Hénon, Stability of interplay motions](https://link.springer.com/article/10.1007/BF01228465) ·
[Hietarinta & Mikkola 1993](https://arxiv.org/pdf/chao-dyn/9304001) ·
[collision-orbit review (1208.6313)](https://arxiv.org/pdf/1208.6313) ·
[Hristov et al. 2023](https://arxiv.org/abs/2308.16159) · [Hristov et al. 2024](https://arxiv.org/abs/2404.16526)
