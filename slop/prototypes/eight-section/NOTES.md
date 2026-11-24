# The figure eight's section, Simó's way

Started 2026-11-21. Companion to `../section/` (the 3:4:2 island): the same survey, but around
the figure eight and in Simó's own setup, so our pipeline can be checked against a published
picture before we trust it on the island.

Source: C. Simó, *Dynamical properties of the figure eight solution of the three-body problem*,
Contemp. Math. 292 (2002), 209–228 (Steve's Downloads/Simo_Eight.pdf). See `../section/NOTES.md`
§6 for a summary of the paper.

## 1. Setup (`core.ts`)

- Equal masses 1/3 (total 1), G = 1, h = −1/2, c = 0. Simó's m1, m2, m3 = our bodies 0, 1, 2.
- Section 𝒞: every passage through a collinear configuration (zero of the signed area, both
  directions). Coordinates (ẋ2, ẏ2, ẋ3, ẏ3) after rotating the line to the x-axis with m1 left
  of m2. The eight passes 𝒞 six times per period: the Poincaré map is the 6th return.
- Starts: the 2D subsection 𝒞₂, v1 = v2 = −½v3, labelled by v3 = (ẋ3, ẏ3). Then c = 0 forces
  the Euler configuration, m3 at the origin and m1, m2 at ∓a with a = 5/(18(K + ½)), K = |v3|²/4.
- **Typo in the paper:** p. 211 prints 𝒞₂ as ẏ2 = ½ẏ3, but E's data and fig. 5 (ẏ2 ≈ −0.57)
  need ẏ2 = −½ẏ3.
- Stops as Simó: a pair closer than 1e-6 ("collision", found by dense sampling of steps that end
  near a close pass), or farther than 10 ("escape"); at most 30 000 passages (5000 map iterates).
- Integrator: switching Levi-Civita (`RegularizedStepper`), tol 1e-12, as the island survey.

## 2. Checks (`check.ts`)

- E (ẋ3 = 0.7494421910777922, ẏ3 = 1.1501789857502275, T = 1.676118923759279) and H3: 6 passages
  per period, |y(T) − y(0)| ≈ 5e-12, 6th 𝒞 point back to the start to ≈ 6e-13. (A first try gave
  2e-6: I had misread two digits of E's ẏ3; read off a 300 dpi render.)
- Cost: a surviving start, 30 000 passages, ≈ 2 s. Random starts in the fig. 2 window: 0.27 s
  average (7.5 % survive); in all of (0, 3]²: 0.05 s.
- Chaos indicator (`frequency.ts`, drift of the map frequencies between the run's halves): at
  the full 5000 iterates tori read 10^−7 … 10^−10 (E's neighbours, Simó's data 1–4), data 5 (his
  "fun torus") 10^−5.9. Frequencies near E: slow ≈ 0.0073, fast ≈ 0.298 turns per map iterate;
  E itself stays within 2e-8. H3 (hyperbolic–elliptic) escapes eventually. At short runs (500
  iterates) the slow mode is unresolved and the indicator is useless near E.

## 3. The survey (`survey.ts`), run `eight`, launched 2026-11-21 ~09:55

simo (7) · grid: fig. 2 window ẋ3 ∈ [0.35, 1.45], ẏ3 ∈ [0.95, 1.45] at step 0.005 (22 321) ·
fine: same window at 0.0025 (66 320 more) · wide: (0, 3]² at 0.01 outside the window (84 339).
Estimated ≈ 8 CPU h; 2 workers at nice 10 (the island survey uses 3 more cores until ~12:30);
auto-packs at the end. Output: output/eight-section/survey/eight/.

Goal: our survivors vs Simó's fig. 2 zone of stability (his grid 5e-4, ours 2.5e-3).

## 4. Comparison with Simó's fig. 2 (`compare-simo.ts`), 2026-11-21

Our survivors drawn on his exact axes (his frame measured from the 300 dpi scan: ẋ3 0.35–1.45,
ẏ3 1.0–1.4, the same window as our grid) → output/eight-section/compare-simo.png (scan | ours |
overlay). With the grid done and the fine phase half done: of our starts inside his frame,
4200 survive in both, 187 only in his, 71 only in ours, 39 114 in neither. Disagreements sit on
the boundaries (resolution 5× coarser than his, and chaotic escape times), plus the thin upper
arc. The main zone, the separate right lobe, the left islets and the lower-left islands all match.

## 5. Viewer

`slop/section-viewer/?scene=eight` (scenes.ts holds both surveys). The overview has survivors
only (first 400 map iterates); stopped orbits load from orbits/<id>.bin when selected. Simó's
data 1, 2 in the (ẋ2, ẏ2) view reproduce his fig. 5 left (band, triangle); data 5 his fig. 6.
