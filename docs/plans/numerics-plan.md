# Numerics section: plan of tests

Started 2026-12-07 (Steve: "for the paper I am going to write a numerics section where we really want to test stuff").
Each claim the pictures rest on gets a test with saved output, a script, and a result recorded here when made. Status:
**open** (no adequate test), **partial** (evidence exists, too small or not saved), **done** (adequate, saved).
Tests are designed with Steve before they are built (docs: one file per test, `numerics-<test>.md`).

## Claims, evidence so far, gaps

| # | Claim | Evidence so far (where) | Status | Gap |
|---|---|---|---|---|
| 1 | Orbits are accurate: Vern9, Float64, tol 1e-12, switching Levi-Civita charts | integrator and regularization comparisons against Double64, 8 starts, one segment (escape-engine-brief.md, "Regularization"; experiments/regularization.txt) | partial | bulk test across the disc and the masses, close encounters, error against end time |
| 2 | The carried derivatives (the stretch) are exact to integration accuracy, through the charts, at fixed time | derivative gate: 1 start, full J, 5 chart legs, two end times, against Double64 central differences: 1e-11..2e-11; without the fixed-time correction 0.1..1.9 (experiments/derivative_gate.txt, 2026-11-23); test/slow/run.jl rows 4, 5, 7. Audit C7 (one direction, 40 of 400, no saved output) and A5 (large stretch) never closed | **open** | first test: `numerics-derivative-test.md` |
| 3 | Stretch limit 1e10 marks the starts whose verdict double cannot be trusted | Float64-with-derivatives against Double64 verdicts: equal masses 2,110 starts (839 settled below 1e10, 0 differ); 1:1:2 6,361 (4,067, 0); 2:2:1 6,361 (3,992, 0); 1:2:4 12,848 (9,348, 0); 1:1.1:1.21 12,848 (5,739, 0). First differing body at largest stretch 9.9e10 (1:1.1:1.21) .. 1.8e12. (experiments/stretch_limit-summary*.txt) | partial | 2:3:4 not tested (the island's masses); the window is level 6 wedges only |
| 4 | An escape verdict is final (ratio 0.1, margin 5) | level-6 wedge comparison (experiments/escape_rule.txt) | partial | run a sample of escaped starts much longer; none may return |
| 5 | End times 1000 / 1e4 change the pictures only near the island | settings comparison 250..4000 (settings_compare.txt); spot-12 1e5 control | partial | island boundary against end time; black as an upper bound (brief, "What the island is") |
| 6 | The pictures are resolved | level 13/14 against 15 strips; P calibration (neighbour agreement against P) | partial | one convergence table per picture type |
| 7 | Reproducible across machines | returned sweep: pass 1 and 1e4 rerun bit-identical on 4 hosts (99,344 + 12,910 starts against our tiles; audit recomputation 1,092 + 240 starts). Free runs: x86 hosts bit-identical; Apple M4 differs per start (below) | done for pass 1 / rerun | free runs: per-start fate unreliable on other CPUs; state as statistics only |
| 8 | Frequency analysis tells tori from chaos | 48 starts against the TypeScript render to 5e-11; crossing-count study | partial | calibrate the drift threshold (against longer runs, against the stretch) |

## Findings to keep (made before this plan)

- Free runs across CPUs (2026-12-07, tiles 14 and 155 against our own runs): identical on DESKTOP-DKQV8D5 and LAURENCE
  (x86); on Apple M4 ("air") at the island edge (tile 14, 18,483 free runs) 97.3% same fate (escaped by 2e4 or not),
  but of the starts bound at 2e4 on either machine only 999 of 1,505 on both (261 bound only on ours, 245 only on the
  Mac): "still bound at 2e4" flips for a third of such starts; symmetric, so the bound fraction per region holds.
  Far sea (tile 155): 99.2..99.4%.
- Not tested: free-run fate against the tolerance (only against the CPU).
