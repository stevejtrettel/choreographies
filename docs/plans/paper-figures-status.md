# Paper figures: decisions and open choices (2026-12-05)

The paper's figures (draft `Start4.pdf`, *Surveying Three-Body Brake Orbits*), worked through in paper
order. Goal: academic style, better than the draft's figures. Scripts in `figures/`, output in
`figures/out/` (not in git). How each script works is in `figures/README.md`.

## Settled

| Fig | What | Status | Make it |
|---|---|---|---|
| 1 | Brake orbit, plane + disc | approved | `node figures/brake-orbit.ts` |
| 2 | Anosova domain | approved | `node figures/anosova-domain.ts` |
| 3 | Hristov's | skipped (not ours) | |
| 4 | Escape refinement: six frames (cells 32, 16, 8, 4, 2, white-balanced mix) + the high-res mix two rows tall | approved 2026-12-05, in the paper as `figures/trettel/escape-refine.pdf` | `node figures/escape-refine.ts --layout=3 --big=~/Downloads/escape-map-pictures-by-position/anosova-white-transparent.png` (scaled to 1600 px wide first) |
| 5 | Cylinder sets: k = 3, 4, 6 / 9, 12, 15, each row ending in a k = 17 zoom (a, b) of a box on k = 15; pastel map colouring carried across panels; words on k = 3, 4, 6 | approved 2026-12-05, in the paper as `figures/trettel/cylinder-zoom.pdf` | `node --max-old-space-size=12000 figures/cylinder-zoom.ts --no-lines` |
| 7 | Shape sphere, its hemisphere as the equal-area disc (middle, the domain a dark sector), and the Anosova plane | approved (three panels, 2026-12-05); in the paper (Start4 `fig: ss`) as `figures/trettel/shape-space.pdf`, Richard's TikZ commented out | `node figures/shape-space.ts` |
| 8 | Moeckel's | skipped (not ours) | |

Fig. 5 decisions: k = 5 has nothing interesting beyond 4; 15 is the deep panel. The leader for 132132
should be short.

- Unequal-mass cylinder sets (§Unequal masses, `fig: mass cyl`): `node --max-old-space-size=14000
  figures/mass-cylinders.ts` (equal-area), copied to `figures/trettel/mass-cylinders.pdf`, with a margin
  note on the grey collision spots and unfinished refinement. The syzygy discs are re-rendered equal-area too.

- Stable 2:3:4 orbit (§Stable brake orbits, `fig: linBrakeGofen`): half a period at true aspect, a ×6 window (a) where blue meets green, and a ×124 window (a′) inside it on two near-collisions (re-integrated finely). `node figures/stable-234.ts`, in the paper as `figures/trettel/stable-234.pdf`, Gofen's picture commented out.

- Syzygy row (§Syzygy type and cylinder sets, `fig: syz row`): F1 (1, 0.8, 0.6), word 13213, the cleanest orbit of the Li–Liao set (no near-binary syzygies); full-width gray syzygy lines, paths as wide as their mass. `node figures/syzygy-row.ts "F1 (1, 0.8, 0.6)"`, in the paper as `figures/trettel/syzygy-row.pdf`. A shape-sphere version for §Syzygies is a possible later add-on.

- Orbit in the plane and on the shape sphere (§Shape Sphere, after `fig: ss`; `fig: orbit shape`): F1 (1, 0.8, 0.6), numbered gray syzygy lines (no brake triangles, no frame or titles) and the shape curve on the 3D mass-weighted sphere with the equator crossings numbered; view lon 100°, lat 15°. `node figures/orbit-shape.ts`, in the paper as `figures/trettel/orbit-shape.pdf`.

- Stable island (§Quasiperiodic neighbors, `fig: kam island`): from the demo's section survey (old computer's output on the Desktop, `output/section/survey/island/results.jsonl`, 24 083 starts, 10 000 crossings), with P, H1, H2 marked. `node figures/kam-island.ts --survey`, in the paper as `figures/trettel/kam-island.pdf`; margin note: Ivan may replace it. The screenshot figure stays until its trace and section are redrawn.

## In progress

**§Syzygies discs, k = 1, 2, with the 11 magnifier**: approved 2026-12-05, in the paper as `figures/trettel/syzygy-discs.pdf` (one figure replacing both TikZ pictures and `mag_x`). `node --max-old-space-size=12000 figures/cylinder-discs.ts pastel --k=1,2 --size=112` (pastel map colouring like Fig 5, k = 1 colours carried into k = 2). Magnifier level with the discs, INSET_Y = 70, E₁ lifted.

Earlier notes: **§6 discs, k = 1, 2, with the 11 magnifier** (`figures/cylinder-discs.ts tree --k=1,2 --size=116`):
- L at the disc's centre, as in the text.
- A magnifier at E₁ on the k = 2 disc shows the real 11 sliver. It uses the refinement censuses
  `eleven`, `eleven-near` and `eleven-tip`, stretched about 660× across the radius. Radius 36 pt, to
  the right of the disc (`INSET_R`, `INSET_ANGLE`).
- The tip was jagged because `eleven` was never refined above y ≈ 0.163. Fixed by `eleven-tip` (x 0.9–3.1e-5,
  y 0.155–0.185; 30 min, 4M starts): the tip is now smooth. Open: the E₁ label touches the magnifier.

**The 11 zoom (paper Fig. 9)**: as a separate figure (`figures/eleven-zoom.ts`) this was ugly.
Replaced by the magnifier above. `eleven-zoom.ts` stays only as a data view.

**§7: cylinder sets for unequal masses** (`figures/mass-discs.ts`): a full-page grid with one row per
mass ratio (1:1:1, 2:2:1, 1:1.1:1.21, 1:1:2, 1:2:4) and one column per k (default 2, 4, 8). It uses
the escape engine's disc, so it lines up point for point with the escape maps.
- Body colours by mass: lightest blue, second lightest green, heaviest orange.
- Open: re-render with `--color=tree` and update its key, which still describes the last-letter
  colouring.

## Body colours (fixed for the whole paper, Steve 2026-12-05)

- Body 1 blue (#2a78d6): the free vertex z of the Anosova domain. Body 2 orange (#eb6834): fixed at
  (−½, 0). Body 3 green (#1baf7a): fixed at (½, 0). E: 1 between 2 and 3; B: the 1–3 collision; L:
  equilateral.
- Unequal masses: blue is always the lightest, green the second lightest, orange the heaviest.
- The escape mix (Fig 4) is white-balanced so that an even three-way split is exactly white.

## Colour: the "tree" scheme (`figures/lib/word-color.ts`, `treeColor`)

Steve: colour should mean something, namely telling apart cylinders with different dynamics. It must
also be the same across all the cylinder figures. Either we colour them all, or none.
- The first letter picks the hue family (body colour).
- Each later letter is a binary choice: the next body in the cycle 1→2→3 or the previous one (a
  repeat counts half).
- Choices alternate between lightness (letters 2, 4, …) and a ±15° hue shift (letters 3, 5, …). Each
  is a binary fraction, so early splits differ a lot and late ones a little.
- Changed 2026-12-05: the first split is now lightness (it was hue), because the blues of 13, 12 and
  11 blurred together.
- On the Anosova domain every word begins 13, so its tree starts at letter 3
  (`--tree-from=3`). Steve: "kind of ok", not decided.
- Rejected: the last letter's hue (unstable across k), escape colours ("not about the cylinders"),
  and a hue shift of ±35° (too wide).
- Still open: colour these figures at all, or keep grays (Fig. 5 is approved in gray). Tree is
  saved as an option everywhere.

## Data facts that shape the figures

- On the Anosova domain every two-letter word is 13 except the 11 sliver (45 words of about 162,600).
  So "two letters" only means something on the disc.
- The whole-domain census is clean to about k = 17. Past that it turns blocky, because the survey
  refined to letters 15–17. `~/Desktop/anosova-borders-k17.svg` holds every border to k = 17.
- 11 near E: a curved wedge, about 8e-5 wide at the rim, tip on the isosceles edge at y ≈ 0.182.
  Double precision holds to x ≈ 1e-7 from the edge.

## Queued

- **Done 2026-12-06** (results in `slop/prototypes/section/NOTES.md` §9; figures
  `node figures/island-survey.ts output/section/survey/island-889 --escaper|--drift`, and the zoom from
  `island-889-zoom-pass1` + `-pass2` with `--name=island-889-zoom`). Was: **Tonight (Steve, 2026-12-05): the 8 : 8 : 9 island survey, on this Mac.** Masses 0.32 : 0.32 : 0.36
  (equal outer bodies, the middle one 1/8 heavier): the near-equal-mass stable family's island, about
  6× the 2:3:4 island's area (Nov 25 decay map, `figures/kam-island.ts --escaper
  --decay=…/island-323236.json --mark=0.07095,0.12379`). The section survey as for 2:3:4
  (`slop/prototypes/section/survey.ts`, `sectionRun`, `analyze`), but at these masses and the
  centre orbit's rest points (0.07095 and 0.12379, half period 1.8487): box x ∈ [0.04, 0.16],
  y ∈ (0, 0.07], spacing 5e-4 (~34 000 starts), 2000 crossings each (calibrated: a torus at 2000
  is a torus at 10 000), and record the escaping body. ~14 core-hours, ~1.5 h on the 10 cores.
  Gives both pictures: escaping body, and frequency drift (tori and resonance web). Needs the
  survey code to take masses (it is written for 3:4:2: `src/sections/brake-342.ts`). Finer
  spacings (2.5e-4: ~55 core-hours) for a borrowed machine.

- **Refinement runs for the cylinder-set zooms** (`figures/cylinder-zoom.ts`), so the zooms can show
  k = 20, smooth at any magnification (like the eleven runs). Two windows, [x0, y0, x1, y1] on the
  Anosova domain: the left edge [0, 0.29, 0.07, 0.36], and below the rim fan point
  [0.36, 0.335, 0.41, 0.385]. The whole-domain census is at its limit there: staircase steps in
  the 0.05 window; words shorter than 17 letters right at the wall. Then set `ZOOM_K = 20`.

- The notches at the binary collisions in the disc runs: compute them (or many points in them) to make
  sure nothing strange happens there (see `eleven-near-euler-run.md`).
- The four unequal-mass disc runs (disc-1121, disc-221, disc-112, disc-124): resume them, they stopped on
  their time budget with cells still queued (disc-124: about 726,000), so the k = 8 borders of
  `figures/mass-cylinders.ts` are not fully refined. Together with the collision notches above, these
  are the grey spots and rough edges a margin note on that figure owns up to.
- eleven-line (the stutter search up the edge): only partly covered.
- A deeper whole-domain run, if a true k = 20 picture is wanted.
- Unequal-mass escape data from the work computer.
- `npm run figures:setup` once, so the scripts also write PDF and PNG.
- Delete the `zz-*` previews in `figures/out/`. Nothing is committed yet.
