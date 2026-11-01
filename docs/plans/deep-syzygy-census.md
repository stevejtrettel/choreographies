# Deep syzygy census: 40-letter words, fine sampling, trusted

Status (2026-11-01): **survey running.**
- **Built:** refinement in priority rounds, the trust rules gap + near-miss
  (`docs/plans/syzygy-trust.md`), and a raster page with windows. Code:
  `slop/census-core.ts`, `slop/refine-census.ts`, `slop/refine-store.ts`,
  `slop/refine-map.ts`.
- **The run:** `output/refine/survey`. The whole region, spacing 0.0025, levels
  0–6 (finest 0.000039), 25 letters, disk of 0.05 cut out, 8 workers, 9-hour
  budget, started 2026-11-01 02:55 UTC.
- **Not built:** §3's second formulation (Lemaître) inside the trust protocol. It
  is used only as an after-the-fact check, so far. Needs Steve's decisions (§8)
and a pilot run (§7) before the long run.

Goal: a map of the free-fall triangle colored by syzygy word, out to 40
letters, at 5–10× the current resolution or finer, so the fractal structure
can be zoomed into. The map must only show letters we can really trust. The
budget is one unattended run of 4–5 hours on this machine (8 cores, 8 GB).
The run is done in batches that are saved as they finish, so a crash loses
little.

Starting point: `slop/syzygy-census.ts --regularize`. That run had spacing
0.0025 (44,442 starts), 20 letters, the disk of radius 0.2 around (½, 0) cut
out, 8.8 min. 97.5% of starts were trusted to 20 letters.

---

## 1. What the existing census tells us

Measured on `output/syzygy-census-first20-excl0.2-reg.json`:

- **Time per letter.** 20 letters takes t ≈ 26 (median; 90th percentile 29).
  So 40 letters will take about t ≈ 50, twice the integration per start.
- **Cost per start.** 528 s × 8 workers / 44,442 starts ≈ 0.1 worker-seconds.
  That covers three regularized runs (tolerances 1e-10, 1e-13, 1e-14) to
  t ≈ 26.
- **How fine the structure is.** The share of starts that border a start with a
  different beginning, at spacing 0.0025:

  | letters | starts on a boundary |
  |---|---|
  | 4 | 3% |
  | 8 | 14% |
  | 12 | 30% |
  | 16 | 53% |
  | 20 | 69% |

  So the current grid resolves about 12–16 letters. Beyond that, most cells
  are smaller than one start.

  Each extra letter shrinks the cells by some factor. A finer grid therefore
  buys only a few more resolved letters. **40-letter cells will be far below
  any uniform grid we can afford**: we will see them only in zoom windows, and
  even there only partly. The plan below accepts this. It spends a uniform
  grid on the overall map, and the rest on refining boundaries and on a few
  deep zooms.

### 1b. First measurement at 40 letters (2026-10-31)

This used the existing census with the present protocol: switching
Levi-Civita at 1e-10 and 1e-13, validated at 1e-14.

```
node slop/syzygy-census.ts 0.01 --first=40 --exclude=0.05 --regularize --validate --tmax=200
```

It ran 3,075 starts, spacing 0.01, with the disk cut down to 0.05. It took
34 s on 8 workers: **0.09 worker-seconds per start, for 40 letters and three
runs.** That is cheaper than §4's estimate.

| trusted to at least | share of starts | escapes counted as known |
|---|---|---|
| 10 letters | 96.3% | 98.4% |
| 20 letters | 95.3% | 97.3% |
| 25 letters | 94.4% | 96.6% |
| 30 letters | 89.5% | 95.2% |
| 40 letters | 80.3% | 88.8% |

- **The 1e-14 run contradicted no trusted word** (0 of 3,075 checked in
  full).
- **Where trust ends before 40 letters:**
  - 243 doubtful, 188 of them after 20 letters;
  - 81 diverged, mostly after 30;
  - 11 disagree;
  - 262 escapes;
  - 4 failed.
- **Time needed:** 40 letters takes t ≈ 48 (median; 90th percentile 57).
- **Near the vertex:** of the 332 starts within 0.2 of (½, 0), 283 are trusted
  to 40 letters. Shrinking the disk to 0.05 costs nothing noticeable.

Consequences:
- **25 letters is a safe target.** About 95% of starts are trusted to 25.
- **Record 40 anyway.** It costs only about 1.5× the time of 25, and the viewer
  greys letters past each start's trusted length. At 40, about 80–89% are
  trusted.
- **Escapes.** "Escape" means a body leaves for good. After that the word is
  the binary's alternation ijij… forever, so its letters are known, not
  guessed. The viewer can show them as inferred, with a different shading
  (decision 6, §8).
- **Budget.** At 0.09 worker-seconds per start, 113,000 worker-seconds buys
  about **1.2M starts**: a uniform 5× grid would fit with the present protocol.
  Lemaître as the second formulation (§3) may cost more; the pilot measures it.
- **At 25 letters, cheaper still.** Steve's first window (2026-10-31):
  - x 0.23–0.315, y 0.4965–0.574, spacing 0.00041 (6× the main map);
  - 39,520 starts in 123 s on 8 workers;
  - **0.025 worker-seconds per start** (25 letters, three runs).

  At that rate the 4.5-hour budget is about 4.5M starts at 25 letters, before
  the cost of a second formulation. A window of about 400k starts takes about
  20 minutes.

## 2. What limits trust, and what smaller steps can and can't do

A letter is wrong if the computed orbit's middle body differs from the true
one. There are three sources of error:

1. **Truncation error.** This is the integrator's own error per step. With
   DOP853 we control it by the tolerance: a tighter tolerance means smaller
   steps.
2. **Round-off.** Double precision carries about 16 digits. Below a tolerance
   of about 1e-14, smaller steps stop helping: round-off accumulates faster
   than truncation error falls. So "extremely small time steps" means
   tolerance 1e-13 to 1e-14 and no tighter. A fixed-step RK4 at tiny h would be
   worse on both counts: it costs many more steps, and its error is still
   larger than DOP853's at 1e-13.
3. **Chaos.** Errors grow, mostly at close encounters. Whatever the error is
   at the start, it is amplified along the orbit. This, not the step size, is
   what will stop trust before 40 letters at many starts.

The pilot (§7) measures how far trust reaches at 40 letters. If round-off is
what stops it, the next step would be extended precision ("double-double"
arithmetic, about 32 digits, perhaps 10–20× slower). That is a separate
project, with its own explainer first. Not part of this plan.

## 3. Trust protocol, version 2

Two **independent formulations**, both regularized, both DOP853:

- **A:** switching Levi-Civita (`RegularizedStepper`). Cartesian far from
  collisions; Levi-Civita for a close pair.
- **B:** Lemaître's global regularization (`PhysicalTimeStepper` with
  `LemaitreThreeBody`). One chart everywhere, every binary collision regular.

They share no coordinates and no switching, so their truncation errors are
unrelated. Agreement between them is much stronger evidence than one method at
two tolerances. Both run at the same tight tolerance (1e-13, or 1e-14 if the
pilot shows it pays).

Each start is advanced in both, compared every Δt = 0.05. Trust ends at the
first of:

| rule | condition |
|---|---|
| disagree | A and B give different letters, in order |
| doubtful | a syzygy whose middle body is decided by a gap under MARGIN × e, where e = max ‖q_A − q_B‖ around it (MARGIN = 10, as now) |
| diverged | e > 1e-3 × size |
| escape | as now |
| failed | either run fails, or takes more than MAX_STEPS steps, or more than a wall-clock budget per start (new; see §5) |
| time limit | t = 200 (enough for 40 letters: about 4× the median) |
| complete | 40 letters trusted |

The tighter of A and B can't be told apart, so we keep A's syzygies; they agree
on every kept letter anyway.

**Validation subsample.** About 1% of starts, spread over every stage, get a
third run: A at 1e-14 with different switching thresholds (enter 0.05,
leave 0.15). We count trusted letters it contradicts. The present protocol
had 1 contradiction in 44,442 starts. We report this number with the map.

**Open question for the pilot: near-collision syzygies.** At a near-collision
the middle body is decided by the close pair's orientation. The gap equals the
pair's distance d, which can be 1e-8. The doubtful rule then needs e < d/10,
which tends to fail at near-collisions even when both runs agree. The
regularized runs know the pair's *relative* vector far better than e suggests.
A better rule would compare the pair distances r_ij of A and B, not absolute
positions. But A and B cross the syzygy at slightly different times, and near
pericenter r_ij changes fast, so the comparison has to be done with care. The
pilot measures how many letters the current rule loses there. We change the
rule only if it matters, and with an explanation first.

## 4. Where to sample

All starts lie on one **dyadic lattice**: spacing h_k = 0.00125 / 2^k, so
every coarser grid is a subset of every finer one. Each start is identified by
integers at the finest level, so stages never repeat a start. The excluded disk
around (½, 0) shrinks from 0.2 to **0.05**: closer starts begin as a tight 2–3
binary, which regularization handles. The pilot checks their cost.

The region's area is 0.307, so a uniform grid of spacing h has about
0.307 / h² starts:

| spacing | vs. now | starts |
|---|---|---|
| 0.0025 | 1× | 49k |
| 0.00125 | 2× | 197k |
| 0.000625 | 4× | 786k |
| 0.0005 | 5× | 1.2M |
| 0.00025 | 10× | 4.9M |

**Budget.** 4.5 h × 7 workers (one core left for the machine) ≈ 113,000
worker-seconds. At an estimated 0.15–0.4 worker-seconds per start (to be
measured), that is **300k–750k starts in total**. A uniform 5× grid (1.2M
starts) does not fit. So, in stages, each finished and saved before the next
begins:

- **S0. Pilot** (about 15 min, run while you're here). See §7.
- **S1. Coarse map, then refine, over and over** (the rest of the budget;
  decided 2026-10-31). This is one loop, not fixed stages.

  1. **Level 0.** The whole region at spacing 0.0025 (about 49k starts,
     minutes).
  2. **Find squares worth refining.** Take every square of 4 neighboring
     starts at level k. It is worth refining if:
     - its corners differ within their trusted letters (up to the target
       depth); or
     - its corners are trusted to different lengths; or
     - a corner is untrusted while a neighbor is trusted.
  3. **Refine.** Add the square's midpoints: 5 new starts at level k + 1, half
     the spacing. Then the new, smaller squares are candidates in turn.
  4. **Priority.** Squares are refined coarsest level first. Within a level,
     the shortest prefix at which the corners differ goes first. So the map
     improves evenly, big boundaries before fine ones, and stopping at any
     moment leaves a usable map.
  5. **Stop** at the time budget, or when no square at a level above the
     floor (spacing 0.00004, about 60× now) is worth refining.

  Uniform regions (one word to the target depth at all four corners) are
  never refined. All the effort goes to the boundaries, which is where the
  fractal is. Zoom windows are then just places where refinement went deep.
  You can also force one: a window from the window tool gets a uniform fine
  grid as level-0 starts of its own.

If the run stops early, every level that finished is a complete map at that
resolution, and the started level adds detail where it got to.

**Trying it first (2026-10-31).** The word maps
(`node slop/syzygy-words-map.ts <census>`) have a window tool. You drag a
rectangle and it prints the command for that window at a finer spacing
(`slop/syzygy-census.ts --window=x0,y0,x1,y1`), with a time estimate. A first
window at about 10× resolution shows what refinement will find before the
long run.

## 5. Batches, saving and resuming

The whole run is driven by one script that can be stopped and restarted at any
point without losing finished work.

- **Jobs.** Each stage is cut into jobs of about 2,000 starts (a rectangular
  block of the lattice, or a list of refinement points). The job list for a
  stage is written to disk before the stage starts.
- **Results are saved per start.** A worker appends one JSON line per finished
  start to `output/deep-census/<run>/<stage>/<job>.jsonl.part`, and renames it
  to `.jsonl` when the job is done. On restart, finished jobs are skipped, and a
  partial job resumes after its last line.
- **Each line holds:**
  - the lattice indices;
  - the word (up to 40 letters);
  - the stop reason and the trusted time;
  - the error estimate e at the end;
  - the smallest gap/e ratio seen;
  - for validation starts, the third run's verdict.

  That is about 120 bytes per start, about 100 MB for the whole run.
- **Nothing can hang a worker.** There is a step cap, plus a wall-clock budget
  per start (for example 30 s), plus try/catch around each start. All three
  record the start as failed, with the reason, and go on. A worker that dies is
  restarted, and its job is retried once.
- **Levels are automatic.** Each refinement level's job list is computed from
  the saved results of the levels before it. Forced windows come from a config
  file.
- **Unattended.** It runs as `nohup caffeinate -is node …`, so it keeps going if
  this session ends and the Mac doesn't sleep. A `progress.log` gets one line a
  minute:
  - stage;
  - jobs done and in progress;
  - starts per second;
  - estimated time left;
  - counts per stop reason;
  - validation contradictions so far.
- **Stop and resume.** `kill` the driver at any time and start it again with
  the same command.

## 6. The viewer

The present page draws one fixed grid. The new data has several resolutions,
so the viewer is a page in `slop/` (served by `npm run slop`):

- **Zoom and pan.** Drag and the mouse wheel, from the whole triangle down to a
  zoom window. Each start is drawn as a square the size of its lattice level.
  Finer starts are drawn over coarser ones.
- **A slider for L** (1–40): the prefix length the colors refer to, with
  colors as in the current word map.
- **Hover.** Highlights every patch of the word under the cursor within the
  view, and reads out the word, its trusted length and its stop reason.
- **A toggle to grey out untrusted letters.** With L = 30, a start trusted to
  only 25 letters is shown grey, not guessed.
- **Escapes de-emphasized.** Letters after an escape are the forced tail
  ijij… (§1b). They are drawn faded, with a toggle to hide them or to
  highlight every start that eventually escapes.
- It loads the `.jsonl` files from `output/deep-census/<run>/`. That is about
  100 MB, so if it's slow we pack them into a binary file first.

## 7. The pilot (S0): what we measure, and what it decides

There are about 3,000 random starts over the region, including the disk down
to radius 0.01 from (½, 0). Each runs to 40 letters with A and B at 1e-13,
plus A at 1e-14 and B at 1e-14 on a third of them. It takes about 15 minutes.
We measure:

- **Cost per start, for A and B separately, and against distance from (½, 0).**
  This decides how many refinement levels fit in the budget, and whether the
  disk can shrink to 0.05 (or less).
- **How far trust reaches.** The share of starts trusted to 20, 30 and 40
  letters, and which rule ends it. If it is mostly "doubtful" at
  near-collisions, see §3's open question. If it is mostly "diverged" or
  "disagree", chaos and round-off are the limit, and 40 letters will be grey
  in much of the map whatever we do.
- **Tolerance.** Does 1e-14 extend trust over 1e-13 by enough to pay its cost?
- **A against B.** How often they disagree on a letter that each is confident
  about on its own. Also a sanity check that Lemaître matches switching
  Levi-Civita on the 20-letter words we already trust.

## 8. Decisions for Steve

1. **Budget split.** *Decided:* coarse level 0, then iterative refinement for
   the whole budget (§4).
2. **Zoom windows.** Which 2–3 places? Pick them on the current 20-letter
   map. Hover shows (x, y); I can add a click-to-copy.
3. **Excluded disk.** Shrink from 0.2 to 0.05 (pilot permitting)?
4. **Two formulations.** Use A = switching Levi-Civita and B = Lemaître as
   the trust pair, rather than one method at two tolerances?
5. **Letters.** 40, with the time limit t = 200? *Since §1b:* compute 40
   letters, and treat 25 as the depth the map should be trustworthy at
   everywhere.
6. **Escapes.** Show the forced tail ijij… after an escape, marked as inferred?
   *Decided:* yes, de-emphasized (faded), with a toggle (§6).

Decided (2026-10-31): coarse first, then refine boundaries over and over (§4, S1), with optional forced windows.
Target depth 25 letters (see §1b).

## 9. What gets built (in order, each checked before the next)

1. `slop/deep-census/core.ts`: one start under protocol v2 (§3), with a test
   that it reproduces the existing census's 20-letter words where both trust
   them.
2. `slop/deep-census/run.ts`: stages, jobs, workers, saving and resuming,
   guards, progress log (§5). Tested by a 5-minute run that is killed partway
   and resumed.
3. The pilot (S0), its report, your decisions.
4. `slop/deep-census-viewer/` (§6). Built while the run goes, on its first levels.
5. The long run.
