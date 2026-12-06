# Plan: how long is the stable segment on the line, across masses? (2026-12-05)

**Question (Steve).** At 2:3:4 the collinear brake starts near P, the collinear periodic brake
orbit at the island's base, form a segment of starts that stay bounded: the island's footprint on
the axis, x ≈ 0.065 … 0.087. How long is that segment at other masses? Plot its length over the
mass triangle: a map with contours (for print), and perhaps a 3D surface, height = length.

## What is already done (`slop/prototypes/mass-survey/`, NOTES §1–8, 2026-11-25)

- **Setup.** A (m1) at (−½, 0), B (m2) at (½, 0), C (m3) at (x, y), at rest, E = −M^{5/3}/2;
  m1 + m2 + m3 = 1, C the middle body (this covers every choice of middle body); m1 ≤ m2 (swapping
  them mirrors x → −x). On y = 0 the motion stays exactly on the line.
- **Every collinear brake orbit** of every triple on a 0.02 grid (`collinear.ts`, `survey.ts`),
  with exact linear stability split **along** and **off** the line (`stability.ts`).
- **Stable both ways is rare**: 48 orbits in 34 of 600 triples, refined to three regions (NOTES §5–6):
  1. **P's band**: a thin arc through 3:4:2 and 4:3:2, m3 ≈ 0.145 … 0.225;
  2. **an upper band** just above equal masses, m3 ≈ 0.36 … 0.41 (a different family, two rest
     points, period ≈ 3.77);
  3. **the heavy-middle corner**, m3 ≥ 0.82 (barely stable, T_off within 0.07 of 2).
- **Island scores** (NOTES §7, `islands.ts`): for 149 stable orbits, the fraction of starts within
  0.02 of the rest point that survive 300 τ. Islands sit along P's arc, in a funnel around
  1 : 1 : 1.125 (about 6× the 2:3:4 island), and in the heavy-middle corner.

The outputs of those runs are on the Mac in `~/Desktop/choreographies/output/searches-2026-11-25/mass-survey/` (from the other machine's zip; maps `survey-h0.02-split.png`, `islands.png`).

So the length is **zero off those regions**: the plot will be ridges along thin arcs, not a hill.
Off them, the collinear orbit is unstable off the line, and no island sits on the axis.

## Two lengths

1. **L_line**: the connected segment of collinear starts around the rest point that stay bounded
   **within the line** (y = 0 exactly, N crossings). Needs only along-the-line stability (wider
   regions: NOTES §5, blue). Cheap: the motion is exactly collinear.
2. **L_plane**: the part of that segment that also survives a small step off the line: starts
   (x, δ), δ = 1e-4, bounded for N crossings. This is the island's footprint, the one that matters.
   At 2:3:4 it should give ≈ 0.022 (x ≈ 0.065 … 0.087); L_line is longer (the collinear survivors
   run to x ≈ 0.049 … 0.099, section NOTES §3).

Both from the rest point outward in each direction: step 1e-4, stop after 5 consecutive escapes
(resonances punch holes; the segment is the connected piece around the rest point, holes of
fewer than 5 steps bridged). N = 2000 crossings, the island survey's section and escape rule
(`slop/prototypes/section/core.ts`); the calibration (docs/plans/island-drift-fine-run.md, step 1)
shows a start's verdict barely changes between 2000 and 10 000 crossings, but check L at 10 000
for a few triples.

## Steps

1. **Calibrate at 2:3:4.** Compute L_line and L_plane for P. Check against the island survey
   (`line` phase and the island's base). Try δ = 1e-5, 1e-4, 1e-3: L_plane should not depend much
   on δ; pick the smallest that is stable.
2. **Follow P's family along its arc.** On the refined band grid (m3 step 0.005, m1 step 0.01),
   every triple where P's family is stable both ways, plus a margin of one grid step around (L
   should go to zero at the edges). Continue the rest point x from neighbour to neighbour (secant on
   f(x) = ẋ′ at the first return, as in `collinear.ts`) so the same family is followed.
3. **The same for the upper band and the heavy-middle corner.**
4. **L_line over the wider along-stable region**, for comparison (cheap).
5. **Plots.** The mass triangle (m3 up, m1 ≤ m2 half, or the full triangle mirrored), colour =
   L_plane, contours; 2:3:4 and the paper's other mass ratios marked. Along P's arc, a 1D plot of
   L_plane and L_line against position on the arc. A 3D surface if it reads.

## Cost

Per triple: ~2 × (50 … 200) starts × 2000 crossings, survivors ~3 s each, escapes < 0.5 s:
~5–15 core-minutes. P's band at the refined grid is a few hundred triples: tens of core-hours.
L_line alone is several times cheaper. A job for the other machine.

## Open questions

- Is L_plane the right "height", or the island's area (the decay-map score of NOTES §7, made
  finer)? Area is the honest size of the island; L_plane is one slice of it, much cheaper.
- δ: a fixed step off the line, or relative to the segment's own width?
