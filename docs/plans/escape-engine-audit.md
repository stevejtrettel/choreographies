# Audit of the escape-engine plan

2026-11-23 (Pacific). Five independent reviewers each read `docs/plans/escape-engine.md` (the plan, as first
drafted) and `docs/plans/escape-structures.md` (the findings log) with one question, and were told to trust
neither. This file records what they found, consolidated, with the author's proposed response. **The plan
has not yet been revised.** Reviewers' scratch scripts are under
`C:\Users\strettel\AppData\Local\Temp\claude\audit-{math,numerics,evidence,tests,software}`.

Reviewer tags: **M** mathematics, **N** numerical analysis, **E** evidence, **T** tests, **S** software and
operations. "M3" means finding 3 of the mathematics review.

Overall verdicts:
- M: every displayed formula in §2, §3.3, §3.5, §3.6, §3.9 is correct (derived by hand; most also checked
  numerically). Errors are in three prose statements.
- N: the integrator design is basically sound, but "definite" as specified does not guard against at
  least three ways of being wrong.
- E: almost every number matches the log and the raw data (recomputed); several headline claims rest on
  less than stated.
- T: several tests cannot fail or have no criterion; most "truths" come from the code under test; rules 1
  and 3 of the plan are not satisfied as written.
- S: not sound or complete as written; the runner's claim scheme has real races on Windows; the
  acceptance experiments need inputs that do not exist in the form the plan assumes.

## A. Ways a "definite" answer could be wrong that the plan does not guard against

**A1. The escape margin ignores numerical error in E\*.** (N1) Λ compares E* with the tidal unit, which
bounds the physics approximation only; the tidal unit shrinks as the body recedes, so a slow escaper passes
any K however small E* is. Measured by the reviewer: double's error in E* is |∇E*| times 3.6e-13 (median),
4.0e-12 (max, 912 starts). Start 482: stretch 7.8e7 (definite under the 1e8 limit), Λ = 5.0, E* = 1.69e-5
in double against 2.01e-5 in double-double: right, with no margin. At stretch near 1e8 any leg with |E*|
below about 1e-4 has an undetermined sign in double.
*Response: accept.* "Definite" must also require |E*| ≥ c · |∇E*| · δ, with δ the measured equivalent
start error and c a stated safety factor. The gradient is already recorded. This is the decision-level
rule noted from the syzygy census, which I had left as "an idea to test". Also specify the fixed-time
correction for ∇E*.

**A2. The reported time is not protected by the stretch rule and depends on the step sequence.** (N2, T16,
T17, M2) Linear interpolation of the leg start between step ends has error of order h²; steps differ about
32-fold between levels. A brief sign change of the radial speed inside one step can be seen at one level and
missed at another; near a tangency the true leg start is discontinuous while the stretch stays finite.
With the kernel, double first differs from settled double-double in leg start at stretch 2.3e9 (one grid
tick), so the safety over the 1e8 limit is about 1.4 decades for the time, not 3. In the engine leg starts
are continuous numbers, so "same leg start" and "identical times" can never hold exactly, and no tolerance
is given.
*Response: accept.* Locate the sign change by root-finding; state a tolerance for comparing times
(scaled by rounding × stretch); add an event margin (how clearly the radial speed crosses zero) to
"definite" for the time.

**A3. "Settled" is under-specified and weaker than what the experiments used.** (N3, M1, T2, T20) Of 1,407
starts where the two double-double levels gave the same body and leg start, 18 had E* differing by more
than 10%: levels a thousandfold apart do agree on discrete outputs while on visibly different orbits. The
"1 ± ρ" argument is correct arithmetic but conditional on ρ ≪ 1, which is what has to be shown; applied to
one decade it would also "prove" safety. It says nothing about discrete fields. By the plan's own
definition (two finer levels) no double-double level can ever be settled.
*Response: accept.* Redefine settled by: discrete fields; leg start within a tolerance; a state gap at a
common landed time, with the along-orbit part removed, below a bound; and successive gaps shrinking by
about the tolerance ratio. Rewrite §3.9's argument as the reviewer suggests. Carry stretch in
double-double so that level has its own limit.

**A4. Errors shared by every level are invisible to the ladder, and the plan's cures are weak.** (N4, T1,
T8, M1) All levels share the equations, the chart rule, the escape test and the coefficients. The mirror
check exchanges only bodies 1 and 2 and cannot see a 1↔2 mislabel, an orientation error, or any physics
error that respects the mirror. The plan says a differently formulated solver "does not exist"; one does:
the engine's own Cartesian chart with switching disabled, in double-double.
*Response: accept.* Add: Cartesian-only double-double against switching runs; all six permutations of the
bodies applied to states; 120° and 240° rotations of the disk; a frame rotated by an arbitrary angle;
forward-then-reversed integration; invariance under changed chart thresholds; a test-only third-party
integrator on a few starts; per-run invariants in the record (energy, angular momentum, centre of mass,
the Levi-Civita check quantity). Consider a proved sufficient escape criterion checked on a sample.

**A5. The error model "error ≈ 2e-13 × stretch" is not purely multiplicative and was calibrated away from
the special places.** (N5, T5) The segment avoids the centre, the rim, the Euler points and the wedge
edges. The reviewer ran 9 starts of their own: near the rim, error / stretch = 4.8e-12 with stretch below
1 (an additive term of about tolerance × steps); near the centre the error grew linearly while stretch
stayed flat. Stretch covers the two start directions, while errors enter all 12 state components.
Stretch at the snapshot is not monotone: it fell between successive snapshots of one leg in 103 of 1,794
runs, by up to 6.8×.
*Response: accept.* Judge "definite" on the running maximum of stretch; use an error model with an
additive term; calibrate on rings near the centre, the Euler points and the edges before any map; compare
the two-direction stretch with a full 12-direction tangent on a sample; validate the tangent at large
stretch against differences of double-double runs.

**A6. The energy test's "zero wrong" left most marginal legs unscored, and is circular.** (E1, T10, N4)
Scored: 3,441 finished legs, 9 with |Λ| ≤ 5. Not scored: 64 open legs, 17 of them with |Λ| ≤ 5; one open
leg would already be called escaped at K = 5 (start 1219, Λ = 6.44). No returned leg came near zero (the
largest Λ of a returned leg is −15.6), so K was never exercised on the return side. The "truth" is the same
double run at ε = 1/200, itself a zero-margin use of the quantity under test.
*Response: accept.* Every leg must be closed (run longer, or in double-double) with no exclusions. Add a
constructed scan of a binary plus third body over eccentricity, phase and orientation with Λ set near ±5,
integrated in double-double far out. Record in every production run the largest Λ reached on any leg that
later turned back; it must stay below K.

**A7. The verdict "escaped" is empirical, not derived.** (M8, N4) Λ > K bounds neither the remainder nor
later change of the pair's elements rigorously.
*Response: accept;* say so in the plan.

**A8. Overflow and NaN in the stretch.** (N6) The largest finite stretch in the data is 1e76; squares
overflow at 1e154; with NaN both `stretch > S_stop` and `stretch < limit` are false.
*Response: accept.* Non-finite stretch means "beyond precision"; scale before squaring; choose S_stop from
the largest later drop below a running maximum.

**A9. Cost and caps near the centre.** (N9) A start at ρ = 1e-3 took about 100,000 steps by t = 20 because
a very tight pair forms; such starts will hit the step cap. Safe, but can swallow a region, and the 18 ms
estimate does not apply there.
*Response: accept;* measure in the calibration of A5; decide whether a cheaper treatment of long
hierarchical legs is needed.

## B. Tests that cannot fail, or are missing

**B1. §7.2's pass condition is true of any data set** ("there is a stretch value below which double never
differs"). (T2) *Accept:* fix numbers before the run (zero disagreements in body and leg start below a
stated stretch, with a minimum count; a minimum settled share; a bound on error / stretch).

**B2. Equal masses hide bugs.** (T3) With masses (1,1,1) the ratios m_i/M_p, m_pair, μ₁ all equal 1/2 and
the octupole vanishes; swapping m_i and m_j, or using the wrong mass combination, is undetectable.
*Accept:* run every start-map, equation and escape-formula test with masses (1, 2, 3.5) as well.

**B3. The Levi-Civita coupling terms have no closed-form test.** (T4) The two-body test zeroes them.
*Accept:* the Lagrange equilateral solution (closed form for any masses) with the chart forced on, for all
three pairs and both orders; the figure-eight; forced-chart against Cartesian on random states; Kepler at
several eccentricities and orientations including the branch cut.

**B4. The integrator tests do not pin the order or the estimator weights.** (T6, S10a, N8) "Error falls
with tolerance" holds for any order. *Accept:* all 200 order conditions through order 8 in extended
precision; conditions for the embedded estimators; a fixed-step slope test (slope 8 ± 0.2); a BigFloat run
as the only check on the double-double arithmetic itself.

**B5. Tautological or criterion-free tests.** (T9, T11, T12, T14, T18, T23) Energy across a switch (true
by construction); landing against a run that also lands; the fixed-time correction checked with itself;
record round trip (writer and reader share the order); "collected file equals an uninterrupted run's"
(records contain seconds); the stretch-stop gate. *Accept;* replace each with the reviewer's independent
version (closed-form landing; exact invariants of the derivative parts such as ∇H = 0 and the vanishing
symplectic form; a golden record parsed from the specification; equality excluding timing fields).

**B6. No tests at all** for lattice naming (T19), the level-comparison tools (T20), leg bookkeeping and
body indices (T16), or domain edges (T5, T21). *Accept;* add the tests listed by the reviewer, including
constructed scatterings in which each body in turn is the known escaper.

**B7. The dual-number tests do not cover what the engine uses** (complex operations, mixed types, abs, min,
max, atan, singular points such as √ at 0 and the eccentricity direction at e = 0). (T15, M5) *Accept.*

**B8. One segment does not support a whole-wedge map.** (T5, N5) 977 of 977 bounds the wrong-definite rate
only below 0.3%. *Accept:* before the first map is read as a map, a three-level comparison on about 10,000
starts chosen by hash across the wedge plus about 500 in each special stratum (near b = 0, the −60° edge,
the rim, the rim corner, the centre and Euler point). Estimated about 17 CPU-hours.

**B9. Closed-form three-body tests of start map plus Cartesian chart are missing.** (T13) *Accept:* the
exact homothetic collapses from the centre and the Euler point against the radial Kepler closed form; the
scaling symmetry.

**B10. Acceptance experiments that only "report".** (T22, S10e) *Accept:* give each a criterion or say
plainly that it is report-only.

## C. Evidence stated more strongly than the data supports

- **C1.** "977 of 977" is body only, with the earlier snapshot test; detection time matched in 915; the
  977 are 437 contiguous runs on one line. (E3) *Accept;* restate.
- **C2.** K2 "passed" compares two double runs of the same code and the same orbit: a check of the
  decision rule's bookkeeping, not of the escape test. (E4, N11) *Accept;* relabel.
- **C3.** "The energy test … established" should read: E* predicts the same double run's later outer
  energy to 0.042 tidal units at ε = 1/10 on escaped legs. (E5) *Accept.*
- **C4.** "Most such starts have enormous stretch" (late escapes): no evidence; only 46 of 160 have a
  stretch recorded. (E6) *Accept;* delete or measure.
- **C5.** "Error ∝ tolerance was observed informally": the only source is the withdrawn experiment. (E7)
  *Accept;* mark unmeasured.
- **C6.** "Measured adequate in double and double-double": the double-double evidence is six starts to
  t = 80; for double there is no adequacy measurement. (E8, N11) *Accept;* restate.
- **C7.** "The stretch matches finite differences": what was tested was a one-direction tangent along a
  pseudo-random direction on 40 of the 400 random starts, with no saved output. (E9) *Accept;* restate, and
  the engine's test must save its output.
- **C8.** "One decade apart, chance agreement is possible" rests on the withdrawn experiment. (E12)
  *Accept;* mark as to be re-tested.
- **C9.** The E_out error of "0.88 tidal units" exceeds what the formula allows in the hierarchical regime
  (at most about 0.67). (M4) *Open:* the data reproduces the 0.88 (E checked the table), so either some legs
  are outside the perturbative regime at ε = 1/2 (where 0.88 occurs) or the bound needs ε small. To check.
- **C10.** Small discrepancies: "95% 7e-13" holds only at some error levels (2.3e-12 at one); "worst
  4e-12" is 4.6e-12 over all levels; "few strips" is 16 runs; "none of the 255 in the uncertain band" can
  only be judged for 130; the stall was "1e-17" in one place and "1e-19" in another; a cross-reference
  points at F§6.6 instead of F§3.2. (E11, E13, E14) *Accept;* correct.
- **C11.** Earlier double-double runs started from double-rounded states, so start-map rounding was
  excluded from "double's error". (N11) Probably negligible, unmeasured. *Accept;* note and measure.

Checked and found correct by E (recomputed from raw records): the Julia/JS figures; the ladder check; the
segment's neighbour counts, exponents and stretch ranges; the first ladder experiment's counts; the
two-direction figures; the sideways-stretch counts; the whole energy-experiment table; every figure of the
uncertain-gap entry; K1 and K3.

## D. Mathematics: text to correct

- **D1.** §3.9 argument (see A3). (M1)
- **D2.** Symmetry statement (M2): give the explicit mirror formula q₁′ = −conj(q₂), q₂′ = −conj(q₁),
  q₃′ = −conj(q₃); it needs only m₁ = m₂; say what is equal (stop reason, body under 1↔2, times, Λ, E*,
  tidal unit, ε, R, the stretch values, ∂E*/∂u) and what flips sign (∂E*/∂v, the stretch direction);
  "identical times" holds only in exact arithmetic.
- **D3.** §3.6 tests (M3): the quadrupole remainder scales as r⁴/R⁵ (ε² in tidal units), and as R⁻⁴ for
  unequal masses; E_out mostly drifts, it does not chiefly oscillate; the residual wobble of E* is of order
  ε^{3/2} tidal units (about 0.03 at ε = 0.1, consistent with the measured 0.042).
- **D4.** Define the eccentricity vector by formula and use the equivalent form without the angle,
  ⟨W⟩ = −m_k μ a² (1 − 6e² + 15 (e·R̂)²) / (4R³), which has no singularity at e = 0. (M5)
- **D5.** Sideways stretch (M6): undefined at v = 0 (t = 0); the inner product should be stated (plain or
  mass-weighted); say whether a landed step's length carries derivatives.
- **D6.** Notation clashes: U (potential and tidal unit), R (vector and length), μ. (M7)

## E. Software and operations

- **E1. Stale-claim takeover causes double processing** (a slow or suspended worker looks dead; two
  workers take over one job; orphan processes after Ctrl-C). (S1, T18) The earlier runner has no claims at
  all: it is one parent with a pool. *Accept:* one coordinator holding a run lock, or liveness by an open
  handle; generation-numbered part files; no-replace rename; `collect` dedupes and asserts.
- **E2. The segment is not on the lattice,** so three acceptance experiments cannot run as specified; its
  generator imports `src/`. (S2, E10) *Accept:* give the kernel an explicit (u, v) entry with its own name
  form and regenerate the segment from its endpoint formula; define the wedge and its boundary.
- **E3. The wall-clock cap and the seconds field break determinism** and the restart test. (S3, T18)
  *Accept:* the step cap is the deterministic cap; record equality excludes timing fields; a determinism
  test across worker counts.
- **E4. Torn and corrupt lines after a crash;** flush is not fsync; a file should be complete because of a
  trailer, not its name. (S4, S5) *Accept.*
- **E5. The record is not sufficient** to reconstruct later decisions: running maximum of stretch;
  stretch at the leg start; E_out, ⟨W⟩, pair energy and eccentricity separately; ε₀ baked into the
  snapshots; which cap fired; energy error, minimum distance, rejected steps, chart changes; role (planned
  or mirror); conventions. (S6, T12d, T10c) *Accept.*
- **E6. Format:** double-double decimal strings do not round-trip (39 of 20,000 failed); no format
  version; about 935 bytes per record (9 GB per 10 million); a header per file. (S7, T14) *Accept.*
- **E7. Reproducibility:** the tree is dirty and `escape/` would be untracked, so a commit identifies
  nothing; record hashes of sources and manifest, the Julia version, the CPU; refuse to resume on a
  mismatch; state that results are bit-reproducible on one machine and not promised across machines; avoid
  library linear algebra and CPU-dependent functions in recorded quantities. (S8, S9) *Accept.*
- **E8. Places the clean room would leak:** the coefficient table (take it from the published source and
  validate by order conditions); the unspecified initial step and failure rules, which would be copied;
  the segment starts; expected values in tests; "the only dependency is DoubleFloats" is false in practice;
  the directory name `escape/` collides with `slop/escape` and `output/escape`. (S10, T7) *Accept.*
- **E9. Naming:** overflow of a² + b² at L ≥ 32; compute the start from the integers so types differ only
  by rounding (ρ² = 2(a² + b²)/4^L is exact); state the scaling of the derivative seeds. (S11) *Accept.*
- **E10. Order of work:** the acceptance experiments come before the runner, so they would again be
  parallelised ad hoc; add a pilot before each experiment (time by outcome, every run stops once its
  verdict is fixed, Steve reviews). (S12) *Accept.*
- **E11. Decisions the plan omits:** cap values per number type; t_max; S_stop; production tolerances; job
  size; mirror share; policy for failed and capped starts; worker count; run-directory naming; disk budget;
  precompiling once before spawning; wedge definition; record format. (S13, N10) *Accept;* add to the
  decision list and the inherited-choices table.
- **E12. Operations:** progress log, per-worker error logs, clean-stop file, keeping the machine awake,
  and a `collect` that verifies before it writes. (S14) *Accept.*

## F. Integrator specification

Incomplete (N7, N8, S10b): initial step; error norm; minimum-step rule; maximum rejections; whether the
summation carry resets at chart changes; step-length type in double-double; which estimator combination.
Landing by re-stepping is sound and full order but must be a side computation, needs a bracketed Newton
with bisection fallback, and its step length must carry derivatives. The existing 30-digit coefficients
satisfy the consistency conditions only to about 1e-29 to 6e-29 (adequate for 1e-25 with 3 to 4 decades to
spare, not 5): regenerate to at least 40 digits. Compensated summation works in double-double but is
unnecessary there. "Step control on values only" does give the derivative of the right thing.
*Response: accept all.*

## G. The result that was pending: double against double-double with the experimental kernel

Finished after the reviews began (`output/escape/kernel_k4.txt`; experimental code, the segment).
- double-double 1e-22 and 1e-25 both escaped on 1,724 starts; same body on 1,550; same body and leg on
  1,448; "settled" by the script's rule (also E* equal to 1e-6) on 1,231;
- double against settled double-double, by double's stretch when Λ passed 5: below 1e8, 757 of 757 the
  same body and leg; below 1e11, 979 the same, 3 with the same body and a leg start one tick different
  (first at 2.3e9), 0 with a different body; the first different body is in the decade 1e11 to 1e12;
- double had no escape by t = 1000 on 25 starts where double-double is settled.
This is subject to A1 to A3 above: "settled" here is the weaker definition, and the comparison shares all
equations and the escape test.

## H. What this means for the plan

The formulas stand. What changes is substantial:
1. "Definite" becomes three conditions, not one: stretch (running maximum) below a limit; E* clear of zero
   by a multiple of its numerical uncertainty; the leg start clearly located.
2. "Settled" is redefined and made a gate with numbers.
3. Independent checks are added that share less with the code under test: Cartesian-only runs, all
   relabellings and rotations, closed-form three-body solutions, unequal masses.
4. Calibration across the wedge, including the special places, comes before any map.
5. The runner's concurrency design is replaced; the record and its format are extended.
6. Every test gets a pass condition that can fail.

---

# Second review (of version 2 of the plan), 2026-11-23

Three independent reviewers read version 2. Tags: **R1** (is every audit item addressed), **R2** (new
mathematics and numerics), **R3** (tests and runner). Their scratch work is under
`C:\Users\strettel\AppData\Local\Temp\claude\review2-{addressed,math,tests}`. **Version 2 has not been
revised in response.**

Overall: the foundations hold and the new formulas are correct, but version 2 added new machinery faster
than it could be justified, and its section 12 ("every item is accepted") was not accurate.

## I. What version 2 got wrong about itself (R1)

- **Not all items were accepted.** The 40-digit coefficients (F) were declined while section 12 says
  accepted. C9 was marked "open, to check" in the audit and closed by assertion in the plan (and 0.68 at
  ε = 1/5 also exceeds the bound of 0.67). The event margin of A2 was replaced, not accepted.
- **Specifics dropped without saying so:** stretch carried in double-double with its own limit (A3); a
  proved sufficient escape criterion on a sample (A4); a decision on cheaper treatment of long hierarchical
  legs (A9); "detection time matched in 915 of 977" (C1); saving test output (C7); the note and
  measurement about double-rounded starts (C11); stretch at the leg start, and ε₀ still fixed inside
  snapshots (E5); record size (E6); the CPU in the header (E7); run-directory naming, disk budget, and caps
  and job size in the inherited-choices table (E11); keeping the machine awake (E12).
- **Wrong citations and numbers:** "A§D" cited for "formulas checked" (the verdict is in the audit's
  preamble and covers version 1 only; new formulas in version 2 had not been reviewed when it said so);
  "8e-10 (F§6.6)" is not in F§6.6 and is a derivative along the segment, not the (u, v) derivative;
  "5.7 CPU-seconds (A§G)" is not in A§G; "18 of 1,407" should be 19 of 1,448 by the raw records;
  "identical bits" for Julia against JS holds only with an identical eighth root. S limits appear as 1e8,
  1e11, 1e12 and "set by 7.1" in different places. The far-out ε changed from 1/200 to 1/2000 unexplained.
- **About a dozen new thresholds are absent from the inherited-choices table** (τ, g_max, the factor 100,
  the 1/64 grid, the 1e-9 leg location, 60% / 3,000 / 1/10 in 7.1, 50 rejections, "100 strips", …).
- **New notation clashes:** u(Q) against the coordinate u; h, K, T, F, ρ each used for several things.

## II. New machinery that depends on things not provided (R1, R2, R3)

- **The level comparison needs states that nothing produces.** "Agree" needs positions at a common landed
  time that depends on the other run; the record holds no state and the kernel has no landing-time input.
  The common time is defined pairwise, so gaps between levels 1–2 and 2–3 can be at different times. The
  "rounding floor" is undefined. "Confirmed" places no bound on the level 1–2 gap; what the conditions
  establish is "level 2 measures level 1's error", which should be its name.
- **"Definite" rests on a model whose second term is undefined.** g(Q) has no formula and is not
  recorded; snapshots lack the step count the model needs; it is not said which S_max applies. Definite
  also requires stop reason `escaped` (Λ reached 100), which contradicts "K chosen when reading": a slow
  escaper with Λ = 5 at the time limit could never be definite at K = 5. The condition for the body tests
  the sign of E* while the verdict is Λ > K.
- **The kernel takes only a name, but several tests need to start from a state** (relabelled and rotated
  states, constructed scatterings, the escape-test scan, handing a leg to double-double).
- **The fixed-time correction is given only for positions.** For E* and the new time, dQ/dt must come
  from correcting the whole state's derivative parts first.

## III. The new reported time, t_peri (R2)

- The formula and its gravitational parameter are correct.
- **It is not constant along a leg at the tolerances set.** The quadrupole makes it drift at about
  (3/8) ε² per unit time; measured on constructed legs, it moves 1e-3 to 8e-3 between the Λ > 5 and
  Λ > 100 moments. So comparing it between runs whose decision steps differ by 1e-3 fails a tolerance of
  1e-6, which is the normal case. The step-sequence dependence (A2) is reduced, not removed.
- **Its formula loses 3 to 9 digits near parabolic orbits,** which is the normal regime far out; the
  universal-variable form is needed.
- **It needs log / sinh,** which are not among the dual-number operations and conflict with the ban on
  library functions in recorded quantities.
- **It is used in gates** (level comparison, independent checks, the first map) while the experiment
  about it is report-only and section 11 lists it as not established.
- Fix: evaluate at a common landed time or a defined event; universal variables; add the functions.

## IV. Calibration (7.1) is circular (R1, R2, R3)

All constants are fitted on the starts that are then judged; three of four pass conditions cannot fail. A
definite start that levels 2 and 3 do not confirm goes unscored. Only the product η₀ × tolerance is
identifiable at one tolerance. Fix: a hash split fixed in advance (fit on half, judge on the rest); the
form of the fit fixed in advance; definite-but-unconfirmed counted as a failure; minimum counts per stratum
and per decade of stretch; tie first-order validity to S_max × δ ≤ a bound instead of a free S_lim. Also:
zero wrong in a few thousand held-out starts bounds the rate near 1e-3, which for a 137,000-start map is
consistent with about 70 wrong definite pixels; the plan should say so or enlarge.

## V. Stretch storage loses information (R2, R3)

Recording G = JᵀJ squares the condition number: the smaller singular value is lost beyond a ratio of about
1e8 (measured: negative determinant in 370 of 1,000 trials at 1e12), and cannot be recovered when reading.
Fix: compute it from J by the 2 × 2 minors and record it. The direction is undefined at ratio 1.

## VI. Tests

**A correct implementation would fail these (R2, R3; several measured):**
- Lagrange solution over 10 periods to 1000 × tolerance: the orbit is unstable for both mass sets (growth
  83× per period for equal masses, measured).
- Order conditions to 1e-28: the published estimator weights have 28 digits; residuals up to 4.6e-28
  measured.
- H = −1 to 8 units of rounding at every level-9 point: 31 units measured near the rim corner, where
  positions reach 800.
- J against differences at stretch 1e10 in double: double's own orbit is off by more than the tolerance.
- The independent-check tolerance (1000 units of rounding × stretch) is below double's measured error.
- Figure-eight return: published starting values have 8 to 16 digits.
- "Values identical with and without derivatives": breaks by design where landing or the stretch stop
  behaves differently with derivatives.
- Throughput ≥ 0.8 × 18: this machine has 8 fast and 4 slow cores.
- "Every test runs for unequal masses": false for the mirror, the rotations, the centre, the Euler point
  and homothetic collapse, which hold only for equal masses.

**These cannot fail (R1, R3):** the stretch-stop row; the edge-start row; the invariants ∇H = 0 and the
symplectic form, which are blind to the fixed-time correction they were meant to test; "no NaN" rows;
the level-comparison tool tests (no negative control); the constructed two-leg test (its "truth" would be
the engine's output).

**Stated requirements with no test (R3):** checked integer arithmetic and the L limit; the mirror hash;
reproducibility; "landing does not alter the main sequence"; every constant of the step controller;
chart hysteresis; snapshot masks; file headers; a flipped byte mid-file; `collect` refusals.

**Tolerances of the form "N × tol" lack a duration, a norm and a growth factor,** and "× S" rows are
vacuous at large S.

## VII. Runner (R3, several measured on this machine)

- **The lock as designed is stale after every abnormal stop** (measured after a hard kill and after an
  interrupt), and a file held open can still be deleted by another process. Fix: an operating-system lock
  on an open handle, released on any death.
- **Julia's rename silently replaces an existing file;** an atomic no-replace needs a hard link or a
  system call. Rename fails while any reader holds the file.
- **On Windows, workers are killed by the system when the coordinator dies** (measured, within 1 s); they
  never see the closed input. A computing worker does not notice closed input unless its loop yields.
- **Claims are redundant** if the coordinator must be told which job a worker holds. Simpler and safer:
  the coordinator assigns jobs over the pipes it already has and is the only process that publishes
  finished files.
- Configuration and plan should be hashed too; a sleeping laptop produces spurious wall-clock stops.

## VIII. Record

Still ambiguous: "hierarchical leg" is undefined; whether all three bodies are tracked at once; a variable
number of snapshots against a parser by column; the mirror record's name and sort key. Size: about 2 kB per
record in double text and 4 kB in double-double, 20 to 40 GB per 10 million, more than the size the first
audit objected to.

## IX. Smaller corrections (R2)

- The start map is singular at all three collision shapes, not one; the wedge's rim corner at −60° is the
  collision of bodies 2 and 3, where the start state diverges.
- DOP853 as published is not first-same-as-last in the usual sense (a 13th evaluation after acceptance is
  reused); the step-too-small rule is meaningless just after a chart's variable restarts at 0; a
  non-finite error estimate must be handled explicitly; "50 rejections" is not in the source.
- Landing: one extra Newton update is enough; the landed ∇t is then small, not exactly zero. Simpler and
  equally accurate: land with a plain step length and apply the fixed-time correction.
- Form s₃ and 2 − n from exact integers before converting, or an L = 30 point near the rim loses 8 digits
  in double. The derivative seed in the integer formula is 1/√2.
- For unequal masses the averaged next term (octupole) reaches 0.03 U_t, making one test marginal.

## X. Verified correct in version 2 (R1, R2)

The wedge inequalities; the state-from-name formulas; the L ≤ 30 limit; the mirror formula and the
±120° relabellings; the angle-free ⟨W⟩ and both bounds; "E_out > 0 whenever Λ ≥ 1"; the remainder orders;
t_peri's formula and gravitational parameter; the general fixed-time correction; the frozen-step
derivative argument; the error-estimate and controller formulas against the published method (from
memory); the homothetic-collapse numbers for equal masses (side 3, T = 3.332; ±2.5, T = 3.927); the
Lagrange frequency; the scaling symmetry; the vanishing of the symplectic form; the count of 200 order
conditions; the level-9 count (about 137,258).

## XI. Order of work (R3)

The tests of steps 1 to 4 already need thousands of orbit runs (up to an estimated 16 CPU-hours for one
row in double-double) before the runner exists. Needed: fast tests (under 2 minutes, every change) apart
from slow tests (at gates, through the runner); and the runner built and tested right after step 1 against
a stub kernel, since its tests need no real kernel.

---

# Third review (of Part I, first version), 2026-11-23

Two independent reviewers read `docs/plans/escape-engine-part1.md`: **T3** (completeness and tests) and
**M3** (mathematics and tolerances; this reviewer wrote an independent DOP853, start map, Levi-Civita
right-hand side and escape formulas in Python with 106-bit arithmetic and ran the test cases; scratch
under `C:\Users\strettel\AppData\Local\Temp\claude\review3-math`). Both confirmed the formulas of §1,
§3.3, §3.5, §3.6. Their findings, consolidated and numbered P1 to P44, each with the response made in
the second version of Part I.

Detail on an earlier statement: the first mathematics reviewer's report said that an RK4 integration in
the Levi-Civita chart agreed with one in Cartesian coordinates through a close passage to 6e-12 for
masses (1, 1, 1) and 4e-12 for (1, 2.5, 0.7).

| id | finding (source) | response |
|---|---|---|
| P1 | The bound B takes its growth factor from the code under test, has no stated tolerance, norm or normalisation in most rows, has no rounding term, and is loose by 1e3 to 1e5, so those rows have no real number (T3-1, M3-13) | B redefined with a rounding term; every row states tol, a literal growth factor, the norm and the length it is relative to; a statement that B rows catch gross errors only; step counts asserted against literal ranges |
| P2 | Rotation row in double-double cannot pass: rotated points contain √3 and explicit names are doubles (T3-2, M3-2) | row run in double with the conditioning-scaled tolerance |
| P3 | Landing: a double step length cannot land to 16 ulp in double-double; contradiction with "step lengths are plain doubles" (T3-2, M3-1) | the landing length has the value type of NT and no derivative parts; stated as the one exception |
| P4 | Chart-rule row: "two pairs below ρ_in" is impossible; a tie is unobservable; "E_tot equals H exactly" is tautological or unattainable (T3-2) | cases removed; the chart selection is a pure function with its own row; E_tot checked through the monitor at the first step of a second chart leg |
| P5 | "Direction undefined when σ₁ = σ₂" never holds exactly in floating point (T3-2, M3-5) | threshold stated; tested on both sides |
| P6 | Dual-number rows: relative tolerances fail under cancellation; no tolerance for + − ×; √ needs perfect squares; generator unspecified (T3-2, M3-8) | errors measured against the sum of absolute values of the derivative's terms; inputs, seed and depth stated |
| P7 | Difference rows: must divide by the actual displacement; norm, points and the tolerance of the difference runs unstated; the 12-direction row marginal (T3-2, M3-21) | stated; the 12-direction row replaced (see P12) |
| P8 | Kepler rows: start anomaly, normalisation, tol unstated; the growth formula is exact only for circular orbits (T3-2, M3-11) | start at apocentre (radial: from rest at 2a); relative to the semi-major axis; tol stated; the formula described as a scale |
| P9 | Ladder energy bound 100 times tighter than the document's own energy bound (T3-2) | the same form as the energy row |
| P10 | "Factor 3 per decade" fails for a correct implementation (measured 2.49) (T3-2, M3-3) | slope of log error against log tol in [0.8, 1.25], and a two-decade ratio of at most 1/30 |
| P11 | `land` not implementable without guessing: return value, T outside the step, just after a chart change, Newton's start and cap, failure to converge, counters (T3-3) | written as a numbered algorithm; rows for each case |
| P12 | Interface omissions: masses; forcing a chart; rule applied to the initial state; direction of integration; test hooks; set-up with m_k = 0; centre of mass of a supplied state (12-direction seeds violate it); failure codes; order of failure checks; summation variant; data format; explicit e5, e3 (T3-4, M3-18) | interface table added; pure functions exposed; each point specified; the 12-direction derivative dropped from Part I in favour of two-direction seeds that preserve the centre of mass, including a pair that changes the energy |
| P13 | §9 overstated what was taken; in-scope items neither taken nor declined: saving test output (A§C7); permutations, rotated frame, changed thresholds, rule-switched against Cartesian-only (A§A4); symplectic invariant (A§B5); domain-edge tests (A§B6); tangent validation at large stretch (A§A5); thresholds missing from §8 (R§I); octupole remark (R§IX). Slope criterion loosened without record. Unsupported statements (T3-5) | each taken or explicitly declined in §9; unsupported statements removed or sourced |
| P14 | Consistency-check labels incomplete (T3-6) | every row whose truth comes from the engine is labelled |
| P15 | The package-integrator row need not pass through a chart leg, is equal-mass only, and names no method (OrdinaryDiffEq's DP8 is the same method) (T3-7) | method named, masses EQ and UN, chart legs required, literal tolerance |
| P16 | The 256-bit row's bound is far above double-double rounding (T3-7, M3-14) | the 256-bit run replays the double-double run's step lengths; bound in units of rounding |
| P17 | Requirements with no test: the err formula; an energy identity for the escape quantities; counters; the ∇t statements; the monitor; restart details; chart-to-chart switch; ∇E_tot; no complex type; summation of the state; numeric values of the escape quantities; E_pair ≥ 0; σ₁ = 0; inputs outside the disk; reduction with a zero (T3-8) | rows added |
| P18 | Order of work: a step-3 row needs the fixed-time state of step 4 (T3-9) | fixed-time state moved to step 3; step 3 split |
| P19 | Budget: quadrature of ⟨W⟩ in time is slow; case counts missing (T3-10) | quadrature in the eccentric anomaly; counts stated |
| P20 | Names: the centre has no reduced form; minimum L, behaviour outside the disk, hex format, θ undefined; collision angles hold for equal masses only; relabelling notation (T3-11, M3-25) | specified |
| P21 | Notation: many symbols with two meanings (T3-12) | notation table rewritten; one meaning each |
| P22 | Dual operation list incomplete; e_p = \|e⃗\| raises for a circular pair (T3-13, M3-9) | list completed; ⟨W⟩ uses e⃗·e⃗ |
| P23 | The complex square root with derivatives gives a silently wrong derivative on the negative real axis under the √0 convention; formula not given (T3-14, M3-9) | explicit two-branch formula; a row with derivatives on the negative real axis |
| P24 | Column scaling of J ambiguous and can overflow again (T3-15, M3-19) | one common factor; the zero case stated |
| P25 | Lagrange: growth rate is ω/√2 (not 0.708 ω) for equal masses, 0.6757 ω for UN; for the stable set the growth is 1 + 3ωt, and the side should be 1; tiers inconsistent (T3-16, M3-10) | corrected |
| P26 | W-remainder fit over random orientations fails near zeros of the angular factor (T3-17, M3-6) | fixed angle with the angular factor away from zero |
| P27 | Direction row: angles unstated; sign convention tested only by chance (T3-18) | angles stated, including the convention's edge |
| P28 | Compensated summation row: only meaningful for non-dyadic step lengths; excluded alternative for err^{1/8} unnamed (T3-19, M3-23) | stated, with a negative control |
| P29 | The published code's reduction limit is 1/0.333, not 3 (T3-20, M3-18) | the source's value used |
| P30 | Where err is rounded before the roots; the initial step's eighth root (M3-18) | stated |
| P31 | Evaluation counts at a leg start and per landing trial; the reused evaluation at a chart change; the first chart; the 50-rejection guard unobservable in double and tested at 51 (T3-4, M3-18) | stated; guard tested at 49 and 50 in double-double |
| P32 | "Identical bits with derivatives" needs the value part of each operation computed exactly as in the plain type (M3-18) | stated |
| P33 | Negative control "by more than 1e-3" is true only away from chart entry (M3-20) | landed at half of the leg; must fail by more than 1e-2 |
| P34 | Order-condition rows should also show the embedded weights are not of higher order; the fixed-step fit needs the asymptotic range (measured orders 7.81, 7.92, 7.96) (M3-22, M3-7) | negative halves added; step counts fixed; band [7.7, 8.2] |
| P35 | E* spread row: E*/U_t with the running U_t is unbounded; construction unspecified (M3-4) | spread measured in units of U_t at the start; construction given |
| P36 | Level-9 count: exactly 136,991; "within 1,600" cannot detect a wrong edge rule (M3-15) | exact counts at levels 6, 8, 9 |
| P37 | Homothetic row: "sides equal to 1e-9" far too loose (measured 4e-16) (M3-16) | 1e-12 and 1e-27 |
| P38 | The landed step's error estimate ≤ 1 is not guaranteed (M3-17) | a failure is returned |
| P39 | Scaling and time reversal compare engine runs; time reversal's growth is the maximum over the run (M3-24, T3-1) | labelled; bound stated |
| P40 | With m_k = 0: body k is still integrated, enters the step control, and gives NaN if it touches a body; the row tests no coupling (M3-12) | set-up stated; purpose stated |
| P41 | H + 1 tolerance has only 3.5× margin near the centre in double (M3 verified table) | conditioning factor floored at 4 |
| P42 | B rows discriminate only gross errors (measured error / B between 1e-6 and 4e-3) (M3-13) | stated in §4 |
| P43 | Intro: promised F§ citations absent; superseded sections of the draft mis-listed (T3-5) | corrected |
| P44 | First-version statements about what earlier reviewers verified were not in the audit record (T3-5) | the detail is recorded at the head of this section and cited |

Verified by M3 on its own implementation (for the record): the wedge ordering and orientation at all
2,110 level-6 points; the state-from-name formulas and seeds; L ≤ 30; conditioning-scaled tolerances at
every level-9 wedge point (worst 3.1 and 4.6 in units of ulp × conditioning, limit 16); σ₂ from minors
within 1.5 ulp × ratio at ratios up to 1e12; all order-condition rows on the repository's copy of the
coefficients (200 trees 2.9e-29; row sums 5.8e-29; order-5 weights 4.7e-28; order-3 weights 2.5e-29); the
Lagrange rows in the Cartesian chart (error / B between 4e-6 and 1.1e-4); the adaptive Kepler rows in both
types (error 2.4e-23 at tol 1e-25); 499,200 landings with no error estimate above 1; the homothetic
collision times and growth (5.6 and 14; 6.7 and 42).
