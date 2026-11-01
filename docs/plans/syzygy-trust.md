# When can we trust a syzygy letter? The error of the deciding gap

Status: **§3 implemented as `--trust=gap` and tested (§6); §7 is a new proposal** (2026-10-31). It changes the "doubtful"
rule of the census (`slop/census-core.ts`). Steve reads this first; then we
implement it as an option and test it against the validation run (§5).

## 1. The rule now

The census integrates each start twice, at tolerances 1e-10 (run A) and 1e-13
(run B). It keeps B's word letter by letter.

Letter n is the middle body at syzygy n. It is the body not in the
farthest-apart pair, so it is decided by the ordering of the three pair
distances. More precisely, by the **gap** g between the longest and the
second-longest distance. If g were 0, two pairs would tie and the middle body
would be ambiguous.

The current rule calls a letter *doubtful* (and stops trusting the word) when

    g < 10 · e,    e = max |q_A − q_B|,

where e is the largest difference between the two runs' positions, at equal
times, at the checks around the syzygy (every 0.05). So e estimates the error
of A's positions, and over-estimates B's.

## 2. Where it fails: near binary collisions

The window test (`output/refine/window-test`) has a grey band of starts
trusted to fewer than 12 letters. Steve identified it as a binary collision
curve. Almost all of it stops after `321`: 4,175 of the 4,972 starts in the
band have letter 4 ruled doubtful.

One start in the band is (0.29642, 0.55472). At its syzygies 4 and 5, bodies 1
and 3 are only 4e-9 apart. Measured with A at 1e-10 and B at 1e-13:

| syzygy | gap g | e (now) | g / e | event error of g | g / that |
|---|---|---|---|---|---|
| 4 | 4.5e-9 | 4.6e-9 | 1.0 → doubtful | 7.4e-12 | 610 |
| 5 | 5.6e-9 | 4.6e-9 | 1.2 → doubtful | 1.8e-11 | 310 |
| 3 (no close pair) | 0.83 | 9.9e-10 | 8e8 | 7.6e-10 | 1e9 |

(The last two columns are explained in §3.)

At a near-collision syzygy the gap equals the close pair's distance d. The rule
then asks the error of absolute positions to be under d / 10. Here it isn't,
so the rule gives up.

But the letter only asks *which of the two close bodies is nearer the third*.
That depends on the close pair's relative position, not on where the pair is
in the plane. Regularization computes the relative position of a close pair
with high relative accuracy. The error in absolute positions is much larger,
and it is shared by both close bodies, so it cancels out of the gap.

## 3. The proposal: compare the gap itself, at each run's own syzygy

At syzygy n, take each run's configuration at **its own crossing time** (A's
syzygy n, B's syzygy n). Fix the pairs by B's ordering: L = the longest, S =
the second longest. Then

    g_A = r_L(A) − r_S(A),    g_B = r_L(B) − r_S(B),    δg = |g_A − g_B|,

and the letter is **doubtful when g_B < MARGIN · δg** (MARGIN = 10, as now).

Two things change, and each matters:

1. **Matching syzygies, not matching times.** The two runs cross syzygy n at
   slightly different times. Near a collision the bodies move fast, so a
   comparison at equal times measures mostly that timing drift (for
   example, Δt = 1.6e-9 at syzygy 4). The timing drift does not change the
   letter. Comparing the configurations at the crossings themselves removes
   it.
2. **The error of the deciding quantity, not of the positions.** δg is the
   error of exactly the number whose sign decides the letter. A common shift
   of positions, or a common error in the two long distances, cancels.

In the table, this error of g is the "event error of g" column. The
near-collision letters then pass with margins of 300–600. Ordinary letters
pass as before, by orders of magnitude.

## 4. Why it is sound, and what could go wrong

- **It still estimates A's error.** A is about 1000× less accurate than B, so
  g_A − g_B is essentially A's error in g. As before, this over-estimates B's
  error.
- **It estimates the right thing.** The letter is right if B's g has the
  correct sign. δg ≥ |B's error in g| (from the first point), and g_B > 10 δg,
  so the sign is safe with a factor-10 margin. The old rule bounded the error
  of g by a sum of position errors, which is valid but loose. At a near
  collision it is loose by a factor of about 1000.
- **Its blind spot: correlated errors.** If A and B are wrong *in the same
  way*, their difference understates the error. That is the case for both the
  old rule and the new one. It is likelier now that a whole close encounter
  sits inside one chart of one method. The cures are:
  - the 1e-14 validation run (an independent check of the kept letters);
  - the second formulation (Lemaître) in protocol v2
    (`deep-syzygy-census.md` §3).
- **The rest stays.** "disagree" (the letters differ) and "diverged" (the runs
  separate by more than 1e-3 of the size, at equal times) are unchanged. The
  new rule replaces only "doubtful". So a run whose trajectory has really gone
  wrong is still stopped by "diverged".
- **Matching syzygies by index.** This assumes the two runs' syzygy n are the
  same event. "disagree" already ends trust as soon as the letters differ.
  Syzygies are found in the same order in both runs, so a missing or extra
  crossing in one run shows up as disagreeing letters, and trust ends there.

## 5. How we test it before using it

1. **Implement it as an option** (`--trust=gap`) next to the current rule. It
   is a few lines in `census-core.ts`: the gap error at matching syzygies.
2. **Rerun the 0.01 grid with both rules,** at 40 letters with `--validate`.
   Compare how far each rule trusts, and how many trusted letters the 1e-14
   run contradicts. Under the current rule that count is 0 in 3,075. The new
   rule must stay at or near 0.
3. **Rerun the window test.** The grey band should shrink to the starts really
   too close to call. Those are the ones whose pair distance at the syzygy is
   at the level of the integration error itself.
4. If the contradiction count rises, raise MARGIN, or keep the old rule for
   near-collision letters, and say so.

## 6. Results (2026-10-31)

`--trust=gap` (`slop/census-core.ts`) has the floor of §3: δg is taken at least
1e-13 × size, in case the two runs' gaps agree by chance.

**Grid of 3,075 starts** (spacing 0.01, 40 letters, disk of 0.05 cut out,
regularized, `--validate`):

| | position rule | gap rule |
|---|---|---|
| trusted to ≥ 20 letters | 95.3% | 96.9% |
| trusted to ≥ 25 | 94.4% | 96.9% |
| trusted to ≥ 30 | 89.5% | 92.9% |
| trusted to ≥ 40 | 80.3% | 87.2% |
| stopped as doubtful | 243 | 7 |
| contradicted by the 1e-14 run | 0 | 0 |

- **No conflicts.** The gap rule never contradicts a letter the position rule
  trusted.
- **Where it trusts more.** It trusts 232 starts further, 2,869 letters in all.
- **Where it trusts less.** It trusts one start 1 letter less. That run got
  further, then stopped as "diverged", which ends trust at the check before.
- **Independent check.** Lemaître's global regularization (no Levi-Civita
  charts, no switching) at 1e-13 reproduces **all 232 longer words exactly**,
  and 195 of 195 control words.

**Window across the binary collision curve** (x 0.285–0.305, y 0.545–0.565,
spacing 0.0004, 2,601 starts, 25 letters):

| | position rule | gap rule |
|---|---|---|
| trusted to all 25 letters | 88.9% | 98.9% |
| trusted to fewer than 12 (the grey band) | 275 starts | 26 starts |
| contradicted by the 1e-14 run | 1 | 1 (the same start) |

## 7. A failure neither rule sees: whether a syzygy happens at all

The contradicted start is (0.2994, 0.5566). Its trusted word is
`3211321321213212312313131`.
- At t ≈ 5.3888 two bodies pass within about 2e-11 (relative to the size) of
  colliding.
- In runs A (1e-10) and B (1e-13) that encounter gives **no** syzygy. In the
  1e-14 run it gives **two** (`3213313…`).
- Lemaître at 1e-12 to 1e-14, and switching Levi-Civita at a start 1e-16
  away, all give A and B's word. So the true word is not known.

Both rules judge **letters of syzygies that both runs found**. Here neither run
found one, so nothing was judged.

The undecided question is whether the signed area Δ crosses zero near the
encounter, or only comes close. Near the encounter, Δ in A and B comes close to
0 without crossing. A and B's closest values differ by more than B's own value
(sampled roughly: −7e-5 against −9e-6), so the crossing is undecided.

**Proposal: a near-miss rule.**
- At every local extremum of Δ (a zero of Δ̇, the slope we already compute),
  record the value Δ_ext, normalized by size², in each run.
- Match A's and B's extrema in order, as with syzygies.
- If |Δ_ext(B)| < MARGIN · max(|Δ_ext(A) − Δ_ext(B)|, floor), trust ends there
  as **doubtful**: the runs cannot tell whether two syzygies happen there or
  none.

Most extrema are far from 0 (the triangle is fat), so the rule costs little
except at near-collisions and near-tangencies. That is exactly where it should
cost.

**This matters most for refinement**, because refinement concentrates starts
along boundaries, and binary collision curves are boundaries. There, "0 or 2
syzygies" is the decision that separates the words on the two sides. We should
add this rule before the long run. It errs on the safe side: it can only shorten
trusted words, and with it the grey band along collision curves comes back,
narrower than before.
