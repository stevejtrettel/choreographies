# Figure-eight demo prototypes

Started 2026-11-22. Pieces of the collaborator demo (docs/plans/eight-section-demo.md), tried here
before they go into `examples/`.

## 1. Torus viewer (`torus.html`, `torus.ts`)

Reads saved orbits from the `eight` survey (served at /eight-section/eight/orbits/<id>.bin:
Float32 [ẋ₂, ẏ₂, ẋ₃, ẏ₃] at the start and every 6th passage). Shows Simó's data 1–5 (survey ids
2–6) by default; `?ids=` picks others.

- 3D mode: three chosen coordinates on the axes, the fourth as color (viridis over the selection's
  range), OrbitControls to rotate. Each axis is scaled to the selection's range so the box is a cube.
- 2D mode: the same points, two coordinates, flat; each torus in its own color.

Open: `npm run slop`, then /prototypes/eight-demo/torus.html.

2026-11-22: works. In 3D the tori show as curled surfaces in several pieces. Problem: data 5 is far
larger than the others, so fitting the box to the whole selection shrinks data 1–2 to specks (and
squeezes the color range). Needs zoom-to-torus or preset views.

## 2. Orbit + live torus (`orbit.html`, `orbit.ts`)

LiveOrbit (regularized, tol 1e-12, fixed frame) from `startState(v₃)` of ../eight-section/core.ts.
Its syzygy detector reports each collinear passage when the animation reaches it (the t = 0 start,
itself collinear, is skipped); every 6th → `sectionCoords` → a point on the torus panel, newest in
orange. Presets E, H3, 1–5 also fetch the survey's saved torus and draw it faintly underneath.
Speed slider is log scale; ?x=&y=&speed= in the URL.

2026-11-22: works. Data 3 at 10×: 221 passages → 36 iterates, and the live points land on the
saved torus (same section as the survey, computed independently in the browser). Syzygy flash
lines turned off (six per period: clutter).

## 3. Simó's picture (`pack-map.ts`, `map.ts`; in `orbit.html`)

`pack-map.ts` packs the survey's grid + fine starts (the full 0.0025 lattice of his fig. 2 window,
ẋ₃ 0.35–1.45 × ẏ₃ 0.95–1.45, 441 × 201 = 88 641 starts, none missing) into one 693 KB file:
output/eight-section/survey/demo/map.bin, Float32 [iterates survived, log10 drift or NaN] per
cell. This is the shareable form: the demo needs no index.json (34 MB).

`map.ts` draws it as a one-pixel-per-start image under a pan/zoom view, fitted to his frame
(ẏ₃ 1.0–1.4). Colorings: Simó's (survived all 5000 iterates: text color) or chaos (viridis on
log10 drift, −10.5 … −3.7). Non-survivors grey, lighter the longer they lasted. E, H3, 1–5 marked;
hover shows v₃ and the fate; click launches the orbit at the exact clicked v₃ (not snapped).

`orbit.html` is now the three-panel layout: map left, orbit top right, torus bottom right.

2026-11-22: works (checked at 1400 px wide: chaos coloring, click in the upper arc launches).
To look at: the grey of the non-survivors barely separates from the page background, so the
data rectangle's edge shows; the survey window extends below Simó's frame (ẏ₃ 0.95).

2026-11-22: Steve: show only Simó's survived/not coloring for now. The chaos menu is removed from
orbit.html; map.ts still has setColoring("chaos").

## 4. Accuracy of the live integration (`accuracy.ts`), 2026-11-22

The live orbit is LiveOrbit with RegularizedStepper (DOP853 inside; Levi-Civita for a close pair),
rtol = atol = 1e-12: the same integrator and tolerance as the survey. Over 5000 map iterates
(≈ 8400 time units, ≈ 5000 periods of the eight):

| start | max |ΔE| | max |c| | section points, 1e-12 vs 1e-14: iterate 100 / 1000 / 5000 |
|---|---|---|---|
| E | 1.8e-8 | 1.2e-10 | 4e-10 / 4e-9 / 2e-8 |
| data 1 | 2.0e-8 | 5e-12 | 4e-10 / 4e-9 / 3e-8 |
| data 3 | 2.1e-8 | 1.3e-10 | 1e-8 / 4e-7 / 7.5e-6 |
| data 5 | 1.8e-8 | 7e-11 | 2e-9 / 8e-8 / 1.3e-6 |

Individual points drift apart slowly (phase error along the torus, roughly linear near E, faster
for data 3), but stay ≲ 1e-5 against tori of size 1e-2 … 1: the pictures are exact to the eye.

## 5. Layout, full torus, 2D/3D section (`orbit.html`, `section.ts`, `torus-worker.ts`), 2026-11-22

Steve's layout: the two landscape views stacked on the left (Simó's starts above, the orbit
below), the section on the whole right half.

- On a click, `torus-worker.ts` runs `sectionRun` (30 000 passages, Simó's stops) in a Web Worker
  and the whole torus appears (≈ 2 s; grey in 2D, colored by the 4th coordinate in 3D). No saved
  survey orbits are fetched any more: every torus is computed in the browser, presets included.
- The animation's map iterates go on top (white), the newest in orange: the point returning
  under the 6th power of the return map.
- `section.ts`: one three.js view for both modes (orthographic + pan/zoom in 2D, perspective +
  rotate in 3D), axes scaled to the torus' range, refit if a live point falls outside.

Checked at 1500 px: data 3, torus complete (5000 iterates) while the animation was at ~20;
2D (body 3) and 3D (ẋ₂, ẏ₂, ẋ₃ colored by ẏ₃) both show it, live points on the torus.

## 6. Stored tori on hover, neighbors, smooth refit (2026-11-22)

Steve: the stored data is for seeing the whole torus of our orbit at once, and having it move
smoothly as the pointer moves over the starts; plus (c) the neighbors' tori faintly.

- `pack-map.ts` also writes `map-ids.bin` (Int32 per grid cell: the survey id), so a grid start
  finds its saved section points, `orbits/<id>.bin` (all of them, up to 5000; kept when ≥ 50).
- Hover on the map → the grid start under the pointer (snapped) → its stored torus, plus the
  stored tori of up to 12 surviving neighbors within 3 grid steps (thinned to 800 points each,
  faint). Live points are hidden while hovering; leaving the map goes back to the launched start.
- Click → snaps to that grid start and launches it; the torus is the stored one, at once. The
  worker is now only for starts off the grid (presets E, H3, 1–5 and typed v₃).
- `section.ts` rewritten: points in raw coordinates inside one group, the fit is that group's
  scale and offset, eased each frame (log scale + center), so moving between tori glides instead
  of jumping. Neighbors don't affect the fit.

For the shareable version these per-start files (1 GB in all) will need packing: e.g. thinned
tori in tiles fetched on demand. Not done yet; the prototype reads the survey files directly.

## 7. Drag to explore, initial-condition preview (2026-11-22)

Steve: the orbit should only show the initial condition while exploring, and integrate on click;
and exploring should be press-and-drag (plain drag only slid the still map around).

- `map.ts` has its own pointer handling now (not viz/pan-zoom.ts): press and drag scrubs through
  the grid starts, release launches the start under the pointer; shift-drag pans, scroll zooms,
  double-click refits to Simó's frame; plain hover only updates the v₃ / fate card.
- While scrubbing, the orbit is paused (speed 0) and hidden, and the start is drawn instead: the
  Euler configuration on its line, each body with its velocity arrow (0.12 world units per unit
  velocity), v₃ below. The section shows the start's stored torus + neighbors (§6).
- Scrubbing over the start already playing shows nothing new (the animation keeps going).
- Auto-fit checkbox + fit button on the section: off keeps the frame fixed (zoom/pan by hand; in
  3D the color scale is fixed too), so tori can be watched changing.

Checked by synthetic pointer events: press/move → "initial condition" preview with arrows; release
→ launches (URL and counter update); release outside the grid launches nothing.

## 8. Background tori, auto-fit default (2026-11-22)

- Auto-fit is off by default (Steve); the first torus is still fitted once so the view starts on it.
- "background" slider (0–300, default 40; ?nbr=): the N nearest surviving grid starts, within a
  square of radius ≈ √N grid steps (≤ 25), each thinned so all together stay near 300 000 points.
- Main torus in 2D is now blue (the map's selection ring) so it stands out from the grey cloud.
- Any start exactly on the grid (URL, preset data 3, typed) now uses its stored torus and
  neighbors (data 1–5 all lie on the 0.0025 lattice); only E, H3 and off-grid typed v₃ use the worker.

2026-11-22: Steve: the background tori fill up the view. Default is now 0, slider max 10 (step 1).
2026-11-22: background tori fainter: 1 px, opacity 0.15, at most 1500 points each.
2026-11-22: fix: with auto-fit off the frame also stayed fixed across launches, so a launched
torus far away / of another size showed as a few scattered points. Now the frame is fixed only
while scrubbing; launching (or returning to the launched start) refits.

## 9. Comparison with Simó's figures (`simo-figs.py`, `compare.html`, `compare.ts`), 2026-11-22

Map: only E is marked now (a dot, no label); H3 and data 1–5 stay as buttons. All seven are
Simó's own values (E p. 210, H3 p. 211, data 1–5 p. 214 "for checking purposes", with his iterate
counts 10 000 / 10 000 / 20 000 / 10 000 / 30 000).

- `simo-figs.py` (python, PIL + pdftoppm) crops his figs. 2 (p. 212), 5 (p. 215, split into its
  four rows) and 6 (p. 216) at 200 dpi into output/eight-section/survey/demo/simo-*.png.
- `compare.html`: his figure on the left, ours on the right. Fig. 2: our survivors on the 0.0025
  grid in his frame (ẋ₃ 0.35–1.45, ẏ₃ 1.0–1.4). Figs. 5–6: each data point integrated in a worker
  for his iterate count (6 passages each), drawn in his axis ranges (read off the figures; fig. 6
  right ẏ₃ 1.0–1.3).

Result: all five tori match his projections in shape and position, both (ẋ₂, ẏ₂) and (ẋ₃, ẏ₃),
including the fun torus (data 5). All survived their full counts; 15–23 s each, 5 workers at once.
Fig. 2: same zone, lobes and islets (as §4 of ../eight-section/NOTES.md).

2026-11-22: ours drawn in the demo style (dark panel, light survivors, blue tori) so his and ours are told apart at a glance.
2026-11-22: comparison fig. 2 now uses the demo map coloring (white survivors, grey lost starts by how long they lasted).

## 10. Comparison PDF (`compare-tori.ts`, `compare-pdf.py`), 2026-11-22

output/eight-section/simo-comparison.pdf, 6 pages, letter landscape:
1. fig. 2: his scan | our survival map (demo coloring: white survives, grey lost, lighter = lasted
   longer), his frame and ticks;
2–6. data 1–5, one per page: his row of fig. 5 (fig. 6 for data 5) on top, ours below at the same
   size, his axis ranges, blue tori on dark panels.
Rebuild: simo-figs.py → compare-tori.ts (our tori at his counts, 35 s; all survive) → pack-map.ts →
compare-pdf.py (matplotlib, tori rasterized at 300 dpi; 𝒞 as mathtext, not in the font).
Fig. 6 right: his ẏ₃ frame is 1.0–1.3 (earlier misread as 1.025; fixed in compare.ts too).

## 11. Info panel (2026-11-22)

ⓘ button at the right of the header opens a card over the page (×, click outside, or Escape
closes): the panels; the section and the 6th-return map; the starts 𝒞₂ and their colors (with the
ẏ₂ = −½ẏ₃ footnote); the buttons E, H3, 1–5; how to use it; how it's computed (integrator,
tolerance, accuracy from §4); the reference. The page itself stays text-free apart from labels.

Data decisions (Steve): online version computes tori live (slow is OK); local version keeps a
precomputed store, not in git. Suggested: one data folder outside the repo, packed per survey,
archived on Zenodo when it matters. Next: polish graphics and viewer, then move a live and a
precomputed version out of slop.

## 12. Visual polish: map and section (2026-11-22)

- Map: a plot area with margins; ticks and numbers in the margins (left, bottom), axis names
  centered (ẏ₃ rotated); the image clipped to the plot area; a thin frame where the survey's grid
  ends; the v₃ card moved to the top right; selection ring in the torus blue; E a plain dot.
- Section: 2D tick numbers along the frame's bottom and left edges (values from the data group's
  eased transform, so they follow the fit); torus points 1.5 px in 2D; live iterates warm yellow
  (#ffd166) so they show on the blue torus, newest still orange; the first fit snaps instead of
  gliding in from the default frame.

## 13. Map title and readout (2026-11-22)

- Title: "initial velocity v₃ · white stable, grey lost" (was a long instruction line).
- pack-map.ts also writes map-fate.bin (Int32 pairs per cell: [collinear passages, fate], fate
  0 survived, 1 collision, 2 escape, 3 other).
- The readout is plain text on its own line under the title (not a card over the map): "v₃ = (…) ·
  stable for all 30,000 syzygies (5,000 returns)" or "· collision / escape after N syzygies (N/6
  returns)". A return = one application of the map = 6 syzygies. The info panel uses the same words.
- Note for testing: synthetic PointerEvents no longer set offsetX reliably here; use real hover.

2026-11-22: readout and info say "near-collision" / "near-escape": they are Simó's stopping rules (pair < 1e-6, pair > 10); the survey computes nothing past them.

## 14. Two frequencies per torus (`naff.ts`, `naff-check.ts`, `naff-survey.ts`), 2026-11-22

Why: the old indicator (../section/frequency.ts `mainFrequency`) takes the single strongest tone of
each body's velocity signal; both bodies' strongest tone is the same mode, so we only ever had one
of a torus' two frequencies.

Method (Laskar-style tone subtraction): signal z_k = ẋ₂ + iẏ₂ at each return, mean removed, Hann
window; repeat 24×: strongest tone (zero-padded FFT peak, golden-section refined), amplitude by
windowed projection, subtract. ν₁ = the strongest tone; ν₂ = the first later tone that is not
k·ν₁ (mod 1) for |k| ≤ 20 within 1e-6. Frequencies are defined only up to integer recombination,
so we report fast = max(|ν₁|, |ν₂|) and slow = min of |±ν₁|, |±ν₂|, |ν₁ ± ν₂| (mod 1).
fft copied from ../section/frequency.ts (private there); that shared file is untouched.

Check (long runs at Simó's counts), body 2 and body 3 agree to all 8 printed digits:

| | fast | slow | returns per slow turn |
|---|---|---|---|
| data 1 | 0.29799777 | 0.00733838 | ≈ 136 |
| data 2 | 0.29778339 | 0.00410438 | ≈ 244 |
| data 3 | 0.29708965 | 0.00427573 | ≈ 234 |
| data 4 | 0.29798348 | 0.01203391 | ≈ 83 |
| data 5 | 0.29128871 | 0.00104124 | ≈ 960 |

E: no tones above noise (a fixed point), as it should be.
Lessons: data 2 needed > 8 tones (harmonics of the slow mode crowd out the fast one); data 5 needed
combination order up to 20 (its tones include 17ν₁, and it is near a 10:3-type structure,
10ν_fast ≈ 3 − 0.087), and then turns out a clean 2-torus with a very slow ν (≈ 960 returns).
Cost ≈ 0.1–0.3 s per orbit at 5000–30000 returns.

## 15. Frequency maps (`naff-survey.ts`, `naff-maps.py`), 2026-11-22

naff-survey.ts over all 8072 stable starts (5000 returns each, body 2's signal, 24 tones, 6 workers):
5.1 min; 8046 with two frequencies → output/eight-section/survey/demo/naff.json ({id, x, y, fast,
slow, drift}). naff-maps.py → output/eight-section/naff-maps.png (whole fig. 2 window) and
naff-maps-zoom.png (main zone): slow (log₁₀), fast, and the two-frequency drift.

First look:
- slow → 0 approaching E (a valley along the zone's axis through E) and grows outward to ~0.1;
- fast is ≈ 0.29–0.298 everywhere in the main zone: highest (≈ 0.298) along the axis through E,
  dropping toward the zone's edges; the right lobe sits at a different fast value (≈ 0.294–0.295);
- drift: a regular core (10⁻⁹–10⁻¹⁰) along the axis through E, thin curved lines across the big
  upper lobe (likely resonance chains, where slow and fast lock to a rational ratio), chaotic
  fringes at the edges of every region. Fast-frequency percentiles: 1 % 0.18, 10 % 0.290, 50 % 0.2947,
  90 % 0.2978, 99 % 0.374 (the tails are the chaotic fringe).
Next: test whether the curved lines are resonances (k·fast + j·slow ≈ integer with small k, j).

## 16. Resonances (`resonances.py`), 2026-11-22

Per start: the lowest-order integer relation k·fast + j·slow = m, |…| < 1e-6, |k| + |j| ≤ 30.
1132 of 8046 starts have one; chance level (same test on shuffled frequencies) 15. So real.
→ output/eight-section/resonances.png (order map above the drift map; whole window and zoom).

They lie on thin curves and lines (resonance lines), plus whole outlying islands:

| relation | starts | where | median drift |
|---|---|---|---|
| 3·fast − slow = 1 | 338 | x 1.0–1.43, y 1.15–1.39: the top arc, far-right islets, band near ẏ₃ ≈ 1.2 | 10^−6.9 |
| 3·fast + 4·slow = 1 | 92 | lower-left arm, x 0.51–0.65, y 1.09–1.11 | 10^−8.0 |
| 6·fast + 5·slow = 2 | 75 | x 0.55–1.07, y 1.04–1.20 | 10^−7.7 |
| 7·fast = 2 | 64 | scattered lines, x 0.49–1.01 | 10^−6.4 |
| 11·fast − 4·slow = 3 | 47 | the right lobe, x 1.13–1.26 | 10^−7.0 |

Reading (to check): the small satellite islands of fig. 2 are not separate stable families but
locked resonant tori (most at 3·fast − slow = 1), presumably around periodic orbits of the map
at their centers; the lines inside the main zone are resonance lines crossing the tori family.
Resonant starts are less regular than the core (drift 10⁻⁶–10⁻⁸ vs 10⁻⁹–10⁻¹⁰ near E).
Next checks: find the periodic orbit at the center of a satellite island; overlay the predicted
resonance curves (k·fast + j·slow = m from the smooth frequency field) on the map.

## 17. Syzygy lines in the orbit (2026-11-22)

Every syzygy now draws a line through the bodies: faint dark grey (#3a3a37, 0.7 s) for the five
in-between ones, bright orange (#e6550d, 1.4 s, the newest torus point's color) for every 6th, the
one that puts a point on the torus. Needed a small additive hook in viz/live-orbit.ts:
`syzygyStyle?: (s) => {color, ms} | null` in LiveOrbitOptions (default behaviour unchanged for the
other examples; tsc clean).

## 18. Freezing at Simó's stop; round ticks (2026-11-22)

- A lost start's survey fate (map.fateOf for grid starts: passages + kind; the worker's run for
  off-grid starts) sets where the animation stops: once the live count reaches the survey's last
  syzygy, it freezes at the next drawn state with a pair < 1e-3 (near-collision) or > 10
  (near-escape), or at the next syzygy as a fallback. A note says "Simó's run stops here (…) after
  N syzygies, M returns. The survey computes nothing past this point." with "continue anyway" (the
  browser's regularized integrator can go on). Checked: (0.605, 1.395) freezes after 251 syzygies.
- Section 2D ticks now at round values (step 1, 2, 2.5 or 5 × 10ⁿ, about 5 per axis).
- Map coloring by frequency: not wanted (Steve).

## 19. Paper look and light/dark (`look.ts`), 2026-11-22

Steve chose a paper-like light design (close to Simó's printed figures), with a dark mode.
- look.ts: two palettes by role (paper, panel, ink, ink2, muted, rule, grid, torus + alpha,
  neighbor, live, now, select, stable, lostEarly → lostLate, syzygy, bodies). "paper": warm
  off-white #f6f3ec, ink #1f1d1a, navy torus #1d3a63 at 0.55 alpha, ochre live points, vermilion
  "now" #c2421b. "night": the same roles on warm charcoal #1b1a18.
- setLook sets the page's CSS variables, overrides the shared viz theme (new: setThemeOverride in
  viz/theme.ts; listeners now also hear overrides; system-following behaviour unchanged for other
  pages), stores the choice (localStorage, guarded), and tells every panel to restyle (map repaint,
  section restyle, preview redraw; the orbit view follows the theme override).
- Map: stable = solid ink, lost = a ramp from ≈ paper (lost at once) to a mid tone (lost late).
  Title/info wording made mode-neutral: "solid: stable, shaded: lost".
- Section: 2D torus as translucent ink points (tone builds up where dense, like print); frame in
  muted ink at 45 %. Header title in a book serif (Iowan Old Style / Palatino / Georgia).
- Toggle: ☾ / ☀ button left of ⓘ. Checked both modes at 1400 px.

## 20. Night is the primary design (2026-11-22)

Steve: dark mode is the style to design around. initialLook() now defaults to "night" (paper stays
as the alternate, via ☀/☾; the choice is stored). Night 2D torus: additive blending at alpha 0.45
(#8fb6ea), so overlapping points add light: folds and edges of a torus glow, open faces stay faint.
Checked with data 5.

## 21. Orbit panel look (2026-11-22)

viz/orbit-view.ts gets an opt-in OrbitViewStyle (defaults unchanged for other pages): `fade`
(trail color lerp(surface, body, age^fade)), `bodyScale`, `halo` ([radius ×, opacity]: a soft disc
of the body color behind each body, following it), `axes` (hide the cross through the origin).
LiveOrbit passes `viewStyle` through. The demo uses fade 2.2 (trails faint for most of their
length, bright near the body), bodies at 0.75×, halo 2.6× at 18 %, no axes, and a tighter frame
(±0.62 instead of ±0.75) so the eight fills the panel. tsc clean.

## 22. Section view polish (2026-11-22)

- Header: title "section 𝒞 · the map's returns" left; one quiet line of controls under it (2D/3D
  as a segmented control, projection select, auto-fit, fit, neighbors), no card. Status line
  (syzygies · returns · torus source) plain muted text at the foot.
- 2D plot area: the frame [−1, 1]² is as large as fits between the header (64 px), the foot (46),
  the tick labels (66 left) and 22 right, centered there (orthographic bounds from the pixel layout).
- Reading aids: faint grid lines (6 % ink) across the frame at the round tick values, 5 px tick marks
  outside the frame, axis names in italic book serif outside the tick numbers.
- Live iterates: per-point colors, the last 24 fading from full live color to 45 % (mixed toward the
  paper), older ones at 45 %; the newest lands with a "ping": size 33 → 11 px and opacity
  35 → 100 % over 450 ms (cubic ease-out), in step with the orbit's orange return flash.
Checked: night 2D and 3D, paper 2D.

2026-11-22: section tick numbers removed (Steve): faint grid lines, tick marks and the axis names stay; plot area grows (left margin 66 → 40).
2026-11-22: neighbors slider removed from the controls (code kept, count 0). Points brighter: torus alpha night 0.45 → 0.75, paper 0.55 → 0.7, size 1.6 → 2 px (3D 2.2); live points 4 px, older ones at 65 % instead of 45 %.

2026-11-22: the section controls (2D/3D, projection, auto-fit, fit) moved into the header, labelled "section", after the "orbit" group (E, speed) and a thin divider; the section panel keeps only its title, and the plot gets the height back.

## 23. Map: no numbers; smooth, bounded navigation (2026-11-22)

- Map axes: numbers removed (Steve); 5 px tick marks at round values and the axis names (italic
  serif, as the section) stay; margins shrink.
- Navigation: input sets a goal view; the shown view glides to it (log-scale and center eased 28 %
  per frame). Pinch (wheel with ctrlKey) and mouse wheel zoom about the pointer; trackpad two-finger
  scroll (pixel deltas with deltaX ≠ 0 or |deltaY| < 40) pans; shift-drag pans; double-click glides
  back to Simó's frame. Limits: zoom 0.9×–60× the fitted scale, center kept over the survey grid.
Checked with the mouse wheel (zoom in about the pointer, zoom-out stops near the full frame).
Trackpad pinch / two-finger scroll not testable here: Steve to try.
2026-11-22: auto-fit checkbox removed; one "fit" button. Frame holds still while scrubbing, each launch refits, fit refits on demand (section.autoFit stays false).

## 24. Superseded (2026-11-22)

The page (orbit.html, map.ts, section.ts, look.ts, torus-worker.ts, torus.html) is superseded by
../section-demo/ (generic, scene-based). The research files here stay: naff*, resonances.py,
compare*, simo-figs.py, accuracy.ts, pack-map.ts (map.bin etc. are no longer read by the new demo).

## Removed (2026-11-24)

The first viewer (orbit.html/ts, section.ts, map.ts, look.ts, torus.html/ts, torus-worker.ts) became
viz/section/ and was deleted; it is in git history before this date. The comparison scripts stay.
