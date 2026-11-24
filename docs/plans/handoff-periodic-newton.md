# Handoff: finding periodic brake orbits with Newton (2026-11-23)

Goal: find periodic orbits inside the 3:4:2 stable island with Newton, classify them (stable or
unstable), and later add all of them to the quasiperiodic demo page as marked, launchable points.

## Where things stand

- **The problem.** Masses 3:4:2. A = 3 at (−½, 0), B = 4 at (½, 0), C = 2 at (x, y), all starting
  at rest (brake starts). Energy E = −M^{5/3}/2. Times are in mean crossing times τ.
- **The collinear orbit (P).** x = 0.07700356293284, y = 0, period 1.77894476749354 τ. Found by
  Newton along the axis: the unknowns are x and the return time, and the equations are the three
  relative speeds vanishing (least squares).
- **Hristov's orbits.** H1 (0.0773074666, 0.0142902207) and H2 (0.0855411271, 0.0027112973). 100-digit
  values are in `slop/prototypes/floquet/ivan-342.json`. Our code confirms both are stable. H1 returns
  through 14 section points per period and H2 through 16.

## Code

- `src/refine/brake-orbit.ts`: `refineBrakeOrbit` (Newton) and `restReturns`. The unknowns are
  (x, y, t) and the residual is G = (ṙ_AB, ṙ_AC, ṙ_BC) at t. G = 0 means the bodies are at rest
  again, or are collinear and moving only across the line (a mirror orbit).
- `slop/brake-search.ts`: the grid search.
  1. Integrate every grid start through k returns and record |G| at each return toward rest.
  2. Take the local dips of |G| as guesses and send them to Newton.
  3. Drop repeats and sort the orbits into rest, mirror and rest-at-mirror-image classes.
  4. Write `output/brake-search/orbits.json`.
- `test/brake-orbit.test.ts`: tests for the Newton.
- `slop/prototypes/floquet/`: the stability test (variational equations, trace test), and NOTES §7.
- Section viewer: `viz/section/`. Public page scene: `examples/brake-search-section/scene.ts`, which
  has H1 and H2 as landmarks and presets. Local demo: `slop/prototypes/section-demo/`.

## Known pitfalls (already fixed, don't reintroduce)

- **Folding the end into y′ ≥ 0** dropped the orbits that come to rest at the mirror image of their
  start. That is why the search missed H1 and H2 at first.
- **H2 needs `--best=20`.** Its dip of |G| is not among the top few.
- **Closest approach.** Step endpoints miss the close passes inside Levi-Civita segments.

## Next steps (Steve to direct)

1. Rerun or extend the search (more returns, a finer grid) and check that it finds H1 and H2 itself.
2. Run the stability test on every orbit found.
3. Later, build the updated demo: put every orbit on the map, marked stable or unstable, each one
   launchable (section-demo NOTES §12).

## Working rules

- Claude writes the code in small, explained pieces, and Steve directs.
- New machinery is prototyped first in `slop/prototypes/<topic>/` with a NOTES.md.
- Keep to plain names, no method jargon, and minimal page text.
- Keep the scope to exactly what Steve asks for.
- The deploy folders `fig8-stability` and `quasiperiodic-stability` come from
  `npm run build:pages`. Nothing is committed.
