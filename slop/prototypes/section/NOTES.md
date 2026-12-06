# The İ = 0 section (prototype)

Status: **slop prototype** (started 2026-11-20). Not in `src/`, not tested. Nothing imports it.

Files:
- `survey.ts`: the overnight survey (resumable, low priority) + `pack` for the viewer (§7).
- `../../section-viewer/`: the viewer page (`npm run slop` → section-viewer; data from
  `output/section/survey/<run>/`, served at `/section/` by vite.config.ts).
- `compare.ts`: switching Levi-Civita vs global Lemaître on the section (§7, check).
- `frequency.ts`: frequency analysis (shared by `survey.ts` and `compare.ts`).
- `core.ts`: shared section code (coordinates, one run, rotation numbers, panel drawing, Ivan's starts).
- `around.ts`: tori around H1 or H2, strobed. `node slop/prototypes/section/around.ts --orbit=H2 [--deltas=…] [--periods=…]`
- `planar.ts`: the planar section for a few starts, three panels, two rotation numbers each.
  `node slop/prototypes/section/planar.ts [--starts=x,y;x,y;…] [--returns=3000] [--name=planar]`
  → `output/section/<name>.{json,png}`.
- `collinear.ts`: the section of the collinear 3–4–2 problem, with rotation numbers.
  `node slop/prototypes/section/collinear.ts [--from=0.044] [--to=0.102] [--n=59] [--returns=600]`
  → `output/section/collinear.{json,png}`.

## 1. What we want

Rick's question: are there KAM tori around the stable progenitor, and do quasiperiodic brake
orbits live on them? A **Poincaré section** makes tori visible: record the state each time
the orbit crosses a surface, here **İ = 0 with Ï < 0** (the maxima of the moment of inertia I,
"the system at its largest"). Every rest is such a point (İ = 0, Ï = −2U < 0), so brake orbits
start on the section.

Dimensions (planar, zero angular momentum, after removing center of mass and rotation, and
fixing the energy): 5. The section is **4-dimensional**, and the tori around the progenitor
(3-dimensional in the energy level, frequencies: the orbit and ν₁, ν₂) cut it in **2-tori**.
Hard to see in a picture.

So first the **collinear problem**: all three bodies on the line. It's an invariant subsystem
(y = 0, ẏ = 0 stays so), with 2 degrees of freedom after removing the center of mass, so its
section is a **2-dimensional plane**. There the progenitor is a fixed point, tori are closed
curves around it, and chaos is scattered dust. It also tells which of the progenitor's ν is the
in-line mode.

## 2. How (collinear)

- Starts: rest on the axis, A = 3 at (−½, 0), B = 4 at (½, 0), C = 2 at (x, 0), scaled to
  E = −M^{5/3}/2 (times in crossing times). A rest start lies on the section with ṡ = 0, and
  the line ṡ = 0 passes through the fixed point, so it meets every invariant curve around it:
  rest starts are enough to fill the picture.
- Integrator: `RegularizedStepper` (switching Levi-Civita), tol 1e-12. Collinear orbits go
  through binary collisions (the progenitor does), which regularization passes as bounces.
- Section crossings: `EventLocator` on İ = 2 Σ m q·v with slope Ï = 4K − 2U, direction + → −.
- Section coordinates: **s = (q_C − q_A)/(q_B − q_A)** ∈ (0, 1), where C sits between A and B,
  and its rate **ṡ**. With the energy fixed and İ = 0, (s, ṡ) determine the state.
- Escape: stop when a pair separation exceeds 20× the starting A–B distance.
- **Rotation number** of a curve about the fixed point: mean turn per return (in turns), with
  angles measured after scaling s and ṡ by the orbit's spread. The average turn doesn't depend
  on that scaling as long as the curve encloses the fixed point.

## 3. Results (2026-11-20)

`--from=0.044 --to=0.102 --n=59 --returns=600`, 35 s.

- **The progenitor is a fixed point**: exactly one maximum of I per period, at
  s = 0.57700356, ṡ = 0 (to 1e-11). (s = ½ + x, since A, B sit at ∓½.)
- **Closed invariant curves fill the region** around it: nested ovals, turning triangular
  toward the edge. Starts with x ∈ [0.049, 0.099] survive all 600 returns; every start
  outside escapes (after 8–318 returns). That is exactly the base of Ivan's white island on
  the axis. **On the axis, the island is the KAM region of the collinear problem; its edge
  is the last invariant curve.**
- **Rotation numbers**: 0.309634 at x = 0.077 (center), falling outward to about 0.2915 at
  the edge (x = 0.049, 0.099). The progenitor's Floquet ν₂ = 0.3096339. So
  **ν₂ = 0.3096 is the in-line (collinear) mode, and ν₁ = 0.0730 is the transverse one.**
  (Settles the open question in `floquet/NOTES.md` §5.)
- **A 3/10 island chain**: the rotation number crosses 0.3 near x ≈ 0.053 and x ≈ 0.095
  (0.299997, 0.300039: a slight plateau), and the picture shows a ring of 10 small islands
  there. Their centers are elliptic (within the line) collinear periodic orbits of period
  ≈ 10 τ0; between them should be 10 hyperbolic ones (Poincaré–Birkhoff). Whether they are
  stable transversally too is not known.
- Outside the last curve: scattered points (orbits that escape).

**Consequence for the resonance guess in `floquet/NOTES.md` §7.** H1's 1/14 ≈ 0.0714 is near the
transverse ν₁ = 0.0730: plausible. H2's 5/16 = 0.3125 was matched to ν₂ = 0.3096, but the
in-line rotation number *decreases* away from the center (twist), so 0.3125 is never reached
in the collinear problem. H2 is off the axis, so the coupling to the transverse mode may shift
it, but the H2 guess is weaker now.

## 4. Planar, first look (2026-11-20)

Section coordinates: the shape z = x′ + iy′ = −½ + (q_C − q_A)/(q_B − q_A) (rotation- and
scale-free; at a rest it is the start's own (x, y)) and its rate ż. Collinear: y′ = ẏ′ = 0 and
x′ = s − ½, so §3 is the slice y′ = ẏ′ = 0. Panels: (x′, ẋ′) in-line projection; (y′, ẏ′)
transverse projection; (x′, ẋ′) at the returns where y′ is at a local maximum (a crude double
section). Rotation numbers: mean turn per return about the progenitor in each projection.

**The planar island is narrower than the collinear one.** From the decay map (y ≥ 0.003) the
island spans only x ≈ 0.066–0.086, against 0.049–0.099 on the axis. Starts (0.065, 0.005) and
(0.088, 0.005) escape (81 and 32 returns), though their collinear neighbors live on tori. So
the outer collinear tori are elliptic within the line but unstable to leaving it.

Starts (3000 returns each, ~3.5 s):

| start | survives | in-line ν | transverse ν | |
|---|---|---|---|---|
| (0.077, 0.005) | yes | 0.1402 | 0.07282 | ≈ pure transverse mode; in-line driven at 2ν₁ |
| (0.077, 0.02) | yes | 0.1403 | 0.07021 | " |
| (0.075, 0.028) | yes | 0.1664 | 0.07045 | fuzzy bands (sticky / thin chaos?) |
| (0.071, 0.005) | yes | 0.3101 | 0.08598 | thin bands: a 2-torus |
| (0.071, 0.012) | yes | 0.3139 | 0.08504 | thin bands: a 2-torus |
| (0.083, 0.005) | yes | **0.312501** | 0.08946 | **16 small ovals**: caught in the 5/16 in-line resonance |
| (0.081, 0.016) | escape (142) | | | |
| **H1** (Ivan) | periodic | **0.142861 = 2/14** | **0.071429 = 1/14** | |
| **H2** (Ivan) | periodic | **0.312500 = 5/16** | **0.125000 = 2/16** | |

What this says:
- **Tori are there in the planar problem**: thin bands in both projections, survival over
  3000 returns, and rotation numbers that converge.
- **The transverse ν₁ falls with transverse amplitude** (0.0730 at the progenitor, 0.0728 at
  y = 0.005, 0.0702 at y = 0.02) and passes **1/14 = 0.0714 near y ≈ 0.014 above the progenitor,
  exactly where H1 sits** (0.0773, 0.0143). **H1 is the 1/14 transverse resonance** of the
  progenitor (its in-line motion is slaved at 2/14).
- **The in-line ν rises with transverse amplitude** (0.3096 → 0.3139), the opposite of its
  collinear twist (§3), so 5/16 = 0.3125 *is* reached off the axis. **H2 is on the 5/16 in-line
  resonance** (with transverse 2/16). This revives the H2 guess of `floquet/NOTES.md` §7.
- The (0.083, 0.005) start sits in a 5/16 resonance zone: 16 small ovals in (x′, ẋ′). But
  **H2's 16 points are not at the centers of those ovals** (they lie on a larger ring in the
  projection). In 4D a resonance zone is not just islands around one periodic orbit: the
  ovals are probably around a resonant invariant circle (transverse phase free), with H2 a
  doubly resonant member elsewhere in the zone. Not checked; projections can mislead.
- The double-section panel is too sparse (≈ 1 return in 14 kept) to show much yet.

## 5. Tori around Ivan's orbits (2026-11-20, `around.ts`)

Starts at rest near the orbit's start, offset in x or in y. Keep every n-th crossing (n = 14
for H1, 16 for H2): near the orbit these return near its start and trace the slice of a torus
around it. Pictures: shadows in (x′, y′), (x′, ẋ′), (y′, ẏ′), zoomed on the start.

**H2** (n = 16; Floquet ν = 0.0393, 0.3356). Offsets 3e-6 … 3e-5: all survive 600 periods,
staying within ~5e-4. **Nested tori around H2**: small closed shapes around the start, growing
into crescent bands. For y-offsets the strobe turns 0.0386–0.0393 per period, **matching
ν₁ = 0.039331**. But the stable neighborhood is small: x + 1e-4 wanders 2e-2 (survives);
x + 3e-4, x + 1e-3, y + 1e-3 escape. H2 swings to the island's edges.

**H1** (n = 14; ν = 0.00036, 0.4872). Different picture:
- x-offsets (1e-5 … 3e-4) stay near H1 and make small rings in (x′, ẋ′): tori around H1.
- y-offsets ≥ 1e-4 don't stay: the strobe slides around a **big loop in (y′, ẏ′) that passes
  through H1 but is centered near the axis**. Reading: H1 is the 1/14 transverse resonance, and
  ν = 0.00036 means its resonance zone is extremely thin in the transverse-amplitude direction.
  These starts are just outside it, on ordinary tori around the *progenitor* with transverse
  rotation slightly off 1/14, so the strobe slips slowly around the whole transverse circle.
- Not settled: 400 periods is only ~0.15 turn of H1's slow mode, so closed rings around H1 in
  that direction would need ~3000+ periods.
- The (x′, ẋ′) rotation per period from the strobe (0.007–0.027) doesn't match ν = 0.4872;
  that mode turns nearly half a turn per period, which a strobe aliases badly. Rotation
  numbers from projections are unreliable when two modes mix.

## 6. Simó 2002 and Richard's suggestion (2026-11-20)

Richard (email 2026-11-20) sent C. Simó, *Dynamical properties of the figure eight solution of
the three-body problem*, Contemp. Math. 292 (2002), 209–228 (Steve's Downloads/Simo_Eight.pdf),
and suggested repeating its analysis near Hristov's orbit. Key decision: the section 𝒞, either
Moeckel's İ = 0 or collinearity (Montgomery: syzygies form a global section at zero angular
momentum).

**What Simó does** (figure eight E, equal masses, h = −1/2, c = 0):
1. Section 𝒞 = passages through collinear configurations (4D: velocities, positions recovered
   from the integrals). The eight and its companions are fixed points of the 6th power of the
   return map.
2. A 2D subsection 𝒞₂ through E (the symmetry ẋ₂ = −½ẋ₃, ẏ₂ = ½ẏ₃), grid step 5e-4: 36e6
   starts, up to 30 000 passages, stop at close approach < 1e-6 or distance > 10. Survivors =
   the **zone of stability** (fig. 2); boundaries refined at step 1e-4 (fig. 3); survivor count
   vs. revolutions decays slowly (orbits that live forever).
3. 2D tori: iterate the map from a few starts in the zone, plot projections on (ẋ₂, ẏ₂) and
   (ẋ₃, ẏ₃) (figs. 5–6): bands.
4. 1D tori (invariant curves of the map; one mode excited): two Cantor families from E, slow
   and fast, found by frequency analysis + zero-finding on the unwanted amplitude; their
   "characteristic curves" in 𝒞₂ (fig. 7). The slow family grows into a triangle that ends at the
   three hyperbolic–elliptic orbits H1–H3 (traces 2.0084, −0.589).
5. Local model: Taylor expansion of the return map at E by high-order numerical differentiation
   (optimal step per order); normal form at order 3: torsion non-degenerate ⇒ KAM applies. A
   semi-global model covers E and the H points.
6. The sharp stability boundary near E = the stable/unstable manifolds of the H points' center
   manifolds (nearly matching homoclinic connections).
7. Mass variation: the eight is totally elliptic only in a tiny triangle of masses (~1e-5).

**Our counterparts:**
| Simó | here |
|---|---|
| 𝒞 = syzygy passages | İ = 0 (maxima of I) |
| 𝒞₂ = symmetric velocities through E | the rest plane = Ivan's decay map (Hill boundary) |
| fig. 2 zone of stability | Ivan's white island (data/decay/island-342.json) |
| E | the progenitor (collinear, fixed point of the map) |
| figs. 5–6 tori | `planar.ts`, `around.ts` (§4–5) |
| fast-mode family of 1D tori | **the collinear invariant curves (§3)**: the line is invariant, so the in-line family is exactly the collinear tori |
| slow-mode family | the transverse family: not yet computed |
| H1–H3 hyperbolic–elliptic | our mildly unstable orbits (T ≈ 2.1–2.4)? Ivan's H1, H2 are elliptic resonant orbits instead |

**Which section.** For *this* problem İ = 0 is better adapted than collinearity:
- The progenitor and the whole collinear subsystem lie *inside* the syzygy section (always
  collinear), so that section is not transversal exactly at the center we study; near it a
  syzygy is just y′ = 0, a crossing of the transverse oscillation (about every 7 breaths).
- İ = 0 makes the progenitor a clean fixed point, contains the rest plane (Hill boundary,
  Rick's question), and is reversible.
- Collinearity is still useful as a *second* cut: within the İ = 0 map, keep the returns where
  y′ crosses 0 (interpolated). That is a 2D slice of the 4D section (Simó's double-section
  idea), on which 2D tori become curves. Equivalently: the y′ = 0 crossings are where the
  syzygy section and ours meet.
- For a global scan far from collinear motion, Richard's global-section theorem matters more.

## 7. The survey and the viewer (started 2026-11-21, overnight)

`node slop/prototypes/section/survey.ts run island --workers=3 --hours=10` (nice 10), launched
00:15 on 2026-11-21; `status island` for progress; it packs itself when done (`pack island` can
also be run any time on partial results). Log: `output/section/survey/island/run.log`.

- 24 083 rest starts, in order: line (481, y = 0, spacing 1.25e-4), ivan (42: H1, H2 and offsets
  ±{1e-6, 1e-5, 3e-5, 1e-4, 3e-4} in x and y), grid (10 890, spacing 5e-4 over x ∈ [0.045, 0.105],
  y ∈ (0, 0.045]), fine (12 670, spacing 2.5e-4 over x ∈ [0.062, 0.092], y ∈ (0, 0.035]).
- Each: up to 10 000 crossings (all saved as Float32 x′, y′, ẋ′, ẏ′ when ≥ 50), escape at 20× the
  starting size. ~17 s per survivor at nice 10.
- Per orbit: **ν_in, ν_tr** = main frequency (Hann window, FFT peak + golden refinement) of
  (x′ − x₀) + i·c·ẋ′ and y′ + i·c·ẏ′ (c equalizes the rms); **drift** = log₁₀ max |Δν| between the
  two halves (Laskar's frequency analysis as a chaos indicator: tori ≲ −7, resonance zones −3…−5,
  chaos/escape ≳ −2 in the test); amplitudes; the smallest |ż| after the start (closest return
  to the Hill boundary) and when.
- Test (`run test --test`, 500 crossings): H1 → ν = 0.14286, 0.07143 (2/14, 1/14); H2 → 0.31250,
  0.12500 (5/16, 2/16); collinear center ν_in = 0.3096.
- Caveat: x′, y′ are normalized by the A–B distance, so they blow up when A and B come close;
  some surviving orbits wander out there. The viewer fits its frame to regular orbits only.

Viewer (`slop/section-viewer/`): left, the starts colored by ν_tr / ν_in / drift / survival
(range inputs; "select range" = all tori with the color in range, e.g. a resonance band);
click / shift-click / shift-drag a box to select; right, the crossings in a 2D view (any two
of x′, y′, ẋ′, ẏ′), the slice |y′| < ε with ẏ′ > 0 (step 1: a 2D slice of the 4D section),
all tori faint behind, selected orbits with all their crossings. URL: ?run=, ?sel=id,…, ?q=, ?proj=.

**Integrator check (2026-11-21, `compare.ts`, 2000 crossings).** The survey uses the switching
Levi-Civita stepper (`RegularizedStepper`, tol 1e-12). Against the global Lemaître regularization
(`PhysicalTimeStepper` + `LemaitreThreeBody`, tol 1e-12), with switching at 1e-13 as a baseline
for what the tolerance alone changes, on 8 orbits (collinear tori mid and edge, H1, H2, an
off-axis torus, the wandering start near H2, the fuzzy band, an escape):
- **ν_in, ν_tr agree to all 7 printed digits in every case**, and the drift indicator agrees.
- Section points agree to ~1e-12 at the first crossing; differences grow to 1e-9 … 2e-7 by 2000
  crossings (phase drift along the torus). On the tori the switching-vs-Lemaître difference is
  larger than the tolerance baseline (e.g. 2e-7 vs 5e-9), so the two integrators' small errors
  differ in kind (Lemaître controls error in fictitious time), but both are far below anything
  visible or anything that moves a frequency.
- On chaotic orbits the baseline and the cross-integrator differences are alike (both just
  amplified by the chaos).
- The escape: all three escape, at crossings 142, 149, 133: the escape *time* is chaotic, the
  outcome isn't.
- Lemaître is 3–5× slower. Verdict: the switching stepper is fine for the survey.

**At the survey's full length** (`compare.ts --crossings=10000 --only=0,2,4,6`; log
`output/section/compare-10000.log`): collinear torus, H1, off-axis torus, fuzzy band.
- Frequencies still agree to 7 digits (one ν_tr differs by 1e-7).
- Pointwise differences after 10 000 crossings: switching vs Lemaître 1e-6 … 5e-6; tolerance
  baseline 2e-8 … 5e-6. Growth ≈ (crossings)², as extrapolated from 2000. Tori are 1e-3 … 1e-2 across,
  so this is invisible.
- Drift indicator: tori 10^−8.4 … 10^−11 with every integrator; the fuzzy band 10^−5.0 with every
  integrator, so its fuzziness is real dynamics (thin chaos or a high-order resonance), not error.
- **The drift indicator depends on run length**: the off-axis torus (0.071, 0.012) showed 10^−5.3
  over 2000 crossings but 10^−8.8 over 10 000 (two close frequencies need a long window to separate).
  Read survey drifts at N = 10 000 only.
- What is *not* trustworthy point by point: chaotic orbits (Lyapunov growth; escape times differ
  between integrators: 142/149/133). Their statistics (chaotic, where they wander, roughly how long
  they last) are what the survey gives.

## 8. Next

Plan agreed 2026-11-21 (Steve):
1. **Trace the transverse (slow) family of 1D tori** once the survey `island` finishes: seed from
   the survey (for each y, the x where the in-line amplitude ampIn is smallest), refine x by
   driving the in-line amplitude to zero (frequency analysis, Simó's zero-finding), plot the family
   over the survey cloud (Simó fig. 7 for our island), see where it breaks near the 1/14 resonance (H1).
2. **The figure eight, Simó's section exactly**, lower resolution: syzygy passages as 𝒞, his
   symmetric 2D subsection 𝒞₂ (ẋ₂ = −½ẋ₃, ẏ₂ = ½ẏ₃) through E, a coarser grid; check our
   survivors against his fig. 2 zone of stability. This validates the pipeline on a published case.
   New prototype folder (slop/prototypes/eight-section/), sharing the survey/viewer machinery.

Older ideas:
- The 3/10 island chain: find its collinear periodic orbits and their planar Floquet multipliers.

## 9. Dense run, preparation on the Windows machine (2026-12-05)

Task from the other machine: a dense lattice of the island (x 0.062–0.090, y up to 0.042,
h = 6.25e-5, ~302 000 starts, 2000 crossings) for the paper's island figure. Not launched yet.

**Reproducibility of the old survey (`recheck.ts`, data in `output/section/recheck-island/`).**
32 old starts rerun here at 10 000 crossings with the same code.
- H1, H2, 10 quiet tori: ν agrees to ~1e-11. Drift within 0.1 for nine; two of the quietest
  (drift < −10.7) differ by 0.4 and 0.8.
- Three high-drift but regular survivors (drift −5.0, −4.3, −0.66): ν to 1e-8, drift identical.
- Seven chaotic survivors: ν differs by 1e-4 to 4e-3, drift by up to 1.7; one now escapes (2708).
- Ten escapes: nine still escape, at other crossings; id 17154 (old: escape at 2974) now survives.
So the test as posed (ν to 1e-7, drift to a few tenths, escapes still escape) fails on chaotic starts.

**Why (`recheck-ulp.ts`, `ulp.jsonl`).** Moving x by one unit in the last place, on this machine
alone, scatters the chaotic starts by the same amounts (fates flip, ν moves in the third decimal);
tori stay put to 1e-11. The code reproduces; a chaotic start's fate and drift at a fixed number of
crossings are not reproducible numbers on any machine.

**Changes.** `survey.ts`: `--box`, `--no-orbits`, folder path fixed for Windows (fileURLToPath).
`sectionRun`: on escape records `escaper` (body outside the closest pair), `pairRatio`, and the
energy test of escape-engine/src/escape.jl at the stopping state (`lambda`, `certain`); the port
(`escapeMargin`) agrees with the Julia function to 2e-15 on 18 cases (`check-margin.ts`). The stop
rule (largest separation > 20 × the start's) is unchanged, and results are identical to the digit
before and after (two reruns, and two full pilots compared row by row).

**Pilot (`dense-pilot2`: the same box at h = 0.001, 1218 starts, 2000 crossings, 8 workers).**
- 404 survive (33%), 6.5 s each, 90% of the CPU; 814 escape (67%), median 0.1 s, median 51 crossings.
- 2.4 s per start on average → about 200 core-hours for the dense lattice on this machine (the
  estimate sent with the task was 110).
- Escaper: mass 2 in 529, mass 3 in 222, mass 4 in 63.
- **40 of the 814 "escapes" (4.9%) fail the energy test**: the far body has negative energy against
  the pair (Λ ≪ 0), so it is on a long excursion and will come back. The 20× rule calls these escapes.
- The far-body geometry is always clear at the stop: closest/largest separation ≤ 0.015.

**Limits.** Node 22.15 here needs `--experimental-strip-types`. With 9 decimals, h = 6.25e-5 halves
exactly twice (the third halving needs a tenth decimal). The energy test does not measure the
numerical error of the state (the known gap in the escape-engine brief).

**Worker count (2026-12-05 evening; `output/section/survey/timing-w*`, `sustained-w*`).** The
machine is throttled (Steve read 1.5–1.6 GHz under load; a 12700KF, 8 fast + 4 slow cores, 20 threads).
- A first test (315 starts each at 8, 12, 16, 20 workers, in that order, 47–73 s each) is NOT usable:
  it mixed worker count with the machine slowing as it warmed (survivors 3.2 s each in its first 47 s,
  against 6.5 s in the six-minute pilot at the same 8 workers).
- The 1218-start pilot workload, in the order run: 8 workers 332 s, 8 workers 368 s, 16 workers
  338 s, 12 workers 364 s, 8 workers 395 s. So 3.1 to 3.7 starts a second whatever the worker
  count; 16 workers is at most ~10–15% ahead of its 8-worker neighbours, and the three 8-worker
  runs themselves slowed by 19% over the 40 minutes. All five give identical results.
- So the dense lattice is about 25 hours of wall clock here at any worker count (23–27 on these
  rates). NOT MEASURED: the rate after hours of load (on 2026-11-25 it kept falling for 15 minutes).
