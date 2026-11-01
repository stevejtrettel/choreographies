# How far can a live orbit's word be trusted? Two formulations, compared letter by letter

Status: **proposal** (2026-11-01). Steve agreed to both parts: a trust check
that runs beside the live orbit, and moving the trust rules from `slop/` into
`src/`. Code follows this note.

## 1. The question

`examples/syzygy-orbits` integrates a start live and spells its syzygy word.
The census vouches for the first 25 letters at most. When the orbit runs
longer, which of its letters can we believe?

## 2. What the census check measures, and where it stops

The census integrates each start twice with the same method (switching
Levi-Civita): run A at tolerance 1e-10 and run B at 1e-13. It keeps B's word,
letter by letter, while:
- the runs agree on the letter;
- the middle body is clearly decided (the gap rule, `syzygy-trust.md` §3);
- no syzygy is in doubt (the near-miss rule, §7);
- the runs stay within 1e-3 of the size of each other ("diverged").

The orbits are chaotic, so A's error grows exponentially, and A drifts away
first. Asked for 300 letters, the check stops early, always as "diverged":

| start | census check trusts | switching LC and Lemaître, both at 1e-13, agree on |
|---|---|---|
| (0.21425, 0.6755) | 60 letters | all 300 letters asked for |
| (0.20375, 0.3403125) | 41 | 167 |
| (0.065625, 0.61875) | 46 | 101 |

So the census check measures the horizon of the cheap run, 1e-10. B's word is
good for much longer, but this check can't show it.

## 3. The proposal: two formulations at the same tolerance

Integrate the start twice, both at 1e-13, in two independent formulations:
- **P:** switching Levi-Civita (`RegularizedStepper`). It uses Cartesian
  coordinates, with a Levi-Civita chart for a close pair.
- **Q:** Lemaître's global regularization (`PhysicalTimeStepper` with
  `LemaitreThreeBody`). It has one chart for all three pairs, a different time
  variable, and no switching.

Compare them letter by letter with the census's rules, applied to P and Q
instead of A and B. Letter n is trusted while:
1. **Both runs have syzygy n, with the same middle body.** Otherwise:
   "disagree".
2. **The gap rule.** g_P ≥ 10 · max(|g_P − g_Q|, 1e-13 · size), where g is
   the gap between the longest and second-longest pair distance, taken at
   each run's own crossing. Otherwise: "doubtful".
3. **The near-miss rule.** At each turning point of the signed area Δ,
   |Δ_P| ≥ 10 · max(|Δ_P − Δ_Q|, 1e-13), and both runs have the turning
   point. Otherwise: "doubtful".
4. **Divergence.** At the syzygy, the two configurations differ by less than
   1e-3 of the size. Otherwise: "diverged".

Trust ends at the first letter that fails, and the reason is kept.

**Why this is sound.**
- **What the difference measures.** P and Q now have errors of the same size,
  so |g_P − g_Q| is about √2 times either one. That is the right size, where
  before (A against B) it was about 1000 times B's error. The margin of 10
  covers the √2.
- **Independence.** The two formulations share no coordinates, no switching
  and no time variable, so their errors are unlikely to be the same. That is
  the blind spot `syzygy-trust.md` §4 named: two runs of one method can be
  wrong in the same way. On the census's test grid, Lemaître already
  reproduced every word the gap rule trusts (§6 there).
- **A cross-check.** An optional third run, P at 1e-14, should agree wherever
  P and Q do. That is cheap, and the tests use it.

**What it can't do.** Every double-precision run loses a chaotic orbit
eventually. Each extra digit of precision buys only about (ln 10)/λ more time,
where λ is the orbit's growth rate of errors. Going well past a few hundred
letters needs more precision (double-double arithmetic, roughly 10–50× slower)
and is not part of this plan.

## 4. Cost

Measured in Node on the three starts above, for 300 letters:
- switching Levi-Civita at 1e-13: 70–100 ms;
- Lemaître at 1e-13: 430–590 ms (about 6× slower).

In the browser this runs in a Web Worker, so the animation doesn't stutter. It
finishes long before the animation reaches letter 300, which takes minutes.

## 5. The code

1. **`src/syzygy/trusted-word.ts`** (new): `TrustedWord`. Given two steppers
   started at the same state, it advances them syzygy by syzygy. It returns
   the word, how far it is trusted, and why trust ended. It holds the rules
   of §3, with the margins and floors as options.
   - `slop/census-core.ts` then uses it for its A/B check. Its saved words
     must come out identical: that is a test.
   - Not while a census run is going. Its workers reload `src/` every round.
     New files can be written, but `src/index.ts` and `census-core.ts` are
     changed only after the run.
2. **`examples/syzygy-orbits/trust-worker.ts`**: the worker. Given a start,
   it runs `TrustedWord` with P and Q out to 300 letters. It posts the
   trusted length and the reason as they become known.
3. **The page:**
   - the live word shows its trusted letters as now, and the letters past
     trust faded, with a marker at the end of trust;
   - the status line reads "trusted to letter k (reason)", and says whether
     the census agrees.
4. **Tests:**
   - `TrustedWord` with (LC 1e-10, LC 1e-13) reproduces the census's saved
     words and reasons on a sample of starts;
   - with (LC 1e-13, Lemaître 1e-13), it agrees with the census wherever
     both trust, and with an LC 1e-14 run wherever P and Q trust;
   - the horizons of §2 are reproduced.
