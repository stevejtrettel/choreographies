# Section demo (generic)

Started 2026-11-22. The cleaned-up form of `../eight-demo/` (whose NOTES §1–§23 record how the design
was reached): one demo for any planar Poincaré section, the problem-specific part in a scene file.
Plan: eight first (this), then the 3:4:2 progenitor's İ = 0 section as a second scene (the test of
the abstraction), then out of slop as a live (hosted) and a precomputed (local) version.

Open: `npm run slop` → /prototypes/section-demo/ (?scene=eight · ?x=&y= · ?speed= · ?mode=3d · ?live=1).

## 1. Scenes (`scene.ts`, `scenes/`)

`Scene` holds everything problem-specific: masses and the start map (x, y) ↦ [q | v]; the starts
grid, the frame the map opens on, landmarks, header presets, the opening start; the section (an
`EventFunction`, optional direction, crossings per return, coordinates of a crossing state and
their names, the 2D views); the survey's returns; `run(x, y)` (a full section run, for live tori);
the stopping rule as seen in the animation (`stopHere`), who stops ("Simó's run") and the fate
words; the orbit view's extent, the segment to flash at a crossing, the preview caption, the
info text; and where the data lives (or null: compute everything live).
`scenes/eight.ts`: Simó's setup on top of ../eight-section/core.ts.

## 2. Data (`pack.ts`, `starts.ts`)

One file per scene, `starts.bin`: Int32, four per grid cell, [returns survived, fate (0 stable,
1 collision, 2 escape, 3 other), crossings, survey id], −1 for no start (the island's Hill region
leaves cells empty). `pack.ts <scene>` writes it from the survey's results.jsonl (how each survey
reads is in pack.ts). Eight: 88 641 starts, 1.4 MB (replaces map.bin, map-ids.bin, map-fate.bin).
`Starts` loads it and answers `cell(i, j)` / `at(x, y)`.

## 3. Torus sources (`tori.ts`, `worker.ts`)

`TorusSource`: `torus(x, y)` (the full torus, however it comes) and `quick(x, y)` (only what is
instant, for scrubbing). `StoredTori`: the survey's saved points of grid starts (≥ 50 returns),
cached, else falls back to `LiveTori`: the scene's run() in a worker (≈ 2–10 s in the browser).
The page uses StoredTori when the scene has data, LiveTori with ?live=1 or no data (the hosted form).

## 4. Panels

- `starts-map.ts`: one pixel per grid start (stable solid; lost shaded by log of returns survived;
  empty cells transparent), landmarks, the launched start's ring; scrub / pick / readout events;
  pinch or wheel zoom about the pointer, two-finger scroll or shift-drag pan, double-click home;
  zoom and pan glide, limits 0.9×–60× the fitted scale, center over the grid. Tick marks, no numbers.
- `section-view.ts`: 2D (scene views) / 3D (three coordinates, color by the fourth); points in raw
  coordinates in one group whose transform is the fit, eased; refit on launch, frame holds while
  scrubbing, fit on demand; 2D grid lines and tick marks at round values; live returns with age fade
  and the landing ping; makes its own overlays (axis names, 3D legend).
- `orbit-panel.ts`: LiveOrbit with the general section hook (viz/live-orbit.ts `section`, new):
  counts crossings, a return every `perReturn`, flashes the scene's segment (faint; "now" color at a
  return); freezes at the survey's stop (note + "continue anyway"); the initial-condition preview.

## 5. Page and look

`index.html` is a skeleton; `main.ts` fills titles and info from the scene and wires the panels
(launch, scrub, header controls, look toggle, info). `demo.css`: the page's styles (cleaned from
eight-demo's; its header groups use `.ctl`, since examples/page.css owns `.controls`). `look.ts`:
night (primary) and paper, unchanged from eight-demo §19–20.

## 6. Shared code touched

- viz/live-orbit.ts: `section` option (any EventFunction, optional direction, onCrossing, optional
  per-crossing `flash` segment), alongside the syzygy path; `viewStyle` and `syzygyStyle` (earlier).
- viz/orbit-view.ts: OrbitViewStyle (earlier). viz/theme.ts: setThemeOverride (earlier).
All opt-in; other examples unchanged; project tsc clean.

## 7. Check (2026-11-22)

Against the old page: same look (night, header groups, map, orbit flashes, section); drag + release
launches with the stored torus; E via the worker (≈ 5–10 s first time); lost start (0.605, 1.395)
freezes at 251 syzygies / 41 returns. Fixed on the way: crossings delivered in the same frame after
the freeze were still counted (old page too). Not yet checked: paper mode visuals, narrow screens.

## 8. The island as a second scene (2026-11-22)

`scenes/island.ts`: masses 3, 4, 2, rest starts (freeFallStart, E = −M^{5/3}/2), section İ = 0
going + → − (maxima of I, direction −1), one crossing per return, coordinates `shape` (x′, y′, ẋ′,
ẏ′), the viewer's six views, landmarks and presets P (progenitor), H1, H2 (Ivan), the survey's
escape rule, orbit extent 1.35, no flash (a maximum of I has no natural segment). Opens on a
stable start next to the progenitor, (0.07725, 0.003). Data: output/section/survey/demo/starts.bin.

What the abstraction got wrong, and the fixes:
1. **Mixed resolutions.** The island survey is a 0.0005 grid, a 0.00025 fine patch and a 0.000125
   line along y = 0: no single lattice holds one start per cell. starts.bin is now a table of starts
   (true x, y as Float64; returns, fate, crossings, id) plus a lattice of indices at the finest step;
   each start covers `size` × `size` cells (pack.ts per survey), coarse first so finer ones overwrite.
   The map draws the lattice; readout, launch and stored-torus lookup use the start's true position.
   Eight: 3.1 MB (was 1.4); island: 24 041 starts on 497 × 373, 1.5 MB.
2. **Start-dependent stops.** The survey's escape is "a pair 20 × the start's widest pair":
   `stopHere(y, fate, y0)` now gets the initial state.
3. **Live cost.** A full island run (10 000 returns) takes 17 s in Node; `Scene.liveReturns`
   (eight 5000, island 2000) is what the worker computes; the status line says how many.
Also: one crossing per return → the status shows only returns; a scene menu replaces the title
(`?scene=`).

Checked (automated pane, which runs slowly, ≈ 17 fps): island opens with its stored torus (a ring in
(x′, ẋ′)), returns counted at the right moments; H1 computed live (2000 returns) shows a finite set
of points (periodic, 14 returns). Not yet judged in a normal browser: animation speed and how long
live tori take.

## 9. The zero-velocity set (island only, 2026-11-22)

On İ = 0 with c = 0 the only motion is the change of shape, so at rest ⇔ (ẋ′, ẏ′) = 0: in the 4D
section the zero-velocity set Z is the 2-plane {ẋ′ = ẏ′ = 0} (the section is all of ℝ⁴: any shape
and shape rate fixes a unique size at the energy). Every start of the map lies on Z. Time
reversal keeps the shape and flips its rate, a reversing symmetry of the map with Fix = Z; a torus
through a rest is symmetric, and a symmetric 2-torus meets Z generically in 4 points.
`Scene.zeroVelocity { rates, near }`; section-view draws Z's projection faintly (a line where one
axis is a rate, a cross at the origin for (ẋ′, ẏ′), nothing in (x′, y′); a plane or line in 3D)
and the torus points truly within `near` (0.3 %, was 2 %: visibly off the line) × the rate span of Z in 4D (color `zero`, green). The status line gives
the nearest approach after the start. Check: the opening torus (0.07725, 0.003) comes to 1.8e-5,
and its near points sit on Z in both (x′, ẋ′) and (y′, ẏ′).

## 10. Preset tori and the start ring (2026-11-23)

`pack-presets.ts` precomputes the island's P, H1, H2 runs (10 000 returns) to
output/section/survey/demo/preset-*.bin; a preset with `stored` loads that file instead of a
2.5 s live run. The section marks the launched initial condition with a ring (look role `start`).

## 11. Promoted to pages (2026-11-23)

The viewer is now `viz/section/` (page.ts: `mountSectionPage({ scenes, makeWorker, stored? })`,
serve.ts: the worker side), the problem computations `src/sections/{figure-eight,brake-342}.ts`
(the slop cores re-export them), the scenes `examples/{figure-eight,brake-search}-section/scene.ts`.
The example pages ship only the map of initial conditions (data/section/<problem>/starts.bin,
copied from output/…/demo/starts.bin; re-copy after re-packing) and compute every torus live.
This slop page is the local version: both scenes, stored tori and presets from output/.

## 12. Public brake page: Hristov's two orbits only (2026-11-23)

P (the collinear periodic brake orbit, our own Newton result) is off the quasiperiodic page for now:
only H1, H2 (Ivan's email) are marked and launchable. Planned next version: a demo that adds every
periodic orbit the brake search finds (output/brake-search/, with stability), marked on the map.
