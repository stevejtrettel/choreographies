# Handoff: the 2:3:4 island on a finer grid (spacing 0.00025), new points only

For the Claude on Steve's work computer. Read this whole file first, then do the steps in order.
Steve gets back only the files you send him (Google Drive), described at the end.

**Change nothing in the code.** If something does not work, stop, write down exactly what happened
(the command, the full error), and tell Steve.

## What this is

Three bodies with masses 3, 4, 2 start at rest: mass 3 at (−½, 0), mass 4 at (½, 0), mass 2 at (x, y).
Near one start, the collinear periodic orbit P at x ≈ 0.0770, there is an island of starts that never
escape. We measure, for each start in the island, whether its orbit lies on a torus (regular) or is
chaotic.

For each start, the code:

1. Integrates the orbit for 100,000 maxima of the moment of inertia I, or until a body escapes
   (`sectionRun` in `src/sections/brake-342.ts`; tolerance 1e-12). At each maximum it records the
   shape z = (z₁, z₂) and its rate ż = (ż₁, ż₂).
2. Splits these points into two planes, (z₁, ż₁) and (z₂, ż₂). In each plane, over a window of W
   consecutive maxima, it subtracts the means and writes each point as one complex number
   u_k = z + i ż. It finds the window's main frequency: the tallest peak of |S(ν)|, with
   S(ν) = Σ w_k u_k e^{−2πiνk} and weights w_k fading to 0 at both ends of the window
   (`mainFrequency` in `slop/prototypes/section/frequency.ts`).
3. Slides the window along the orbit W/8 at a time, for W = 2,000, 5,000 and 10,000. The **spread**
   for W is log₁₀ of the standard deviation of the main frequency over the windows, taking the larger
   of the two planes. Small means the frequency does not move (regular). On the coarser grid, 321 of
   the 364 bound starts in the black region came out below 10⁻⁷ (W = 10,000).

The starts are a grid in (x, y): x = 0.036 + h·i, y = 0.0005 + h·j, kept where the island picture
(`docs/stable-story/figures/island-fates.png`) is black or magenta, or under the triangle marking P
(`gridStarts` in `figures/lib/island-mask.ts`). Each spacing h contains the grid of spacing 2h. The Mac
has run h = 0.001 and is running h = 0.0005. **Your job: h = 0.00025, only the points that are not on
the 0.0005 grid: 4,867 starts.**

The script that does all of this: `slop/prototypes/section/island-grid.ts`. Its header comment
documents every step and the output format.

## Setup

1. Node 24 or later (`node --version`). The Mac used Node 26.13.1. Node runs the `.ts` files directly;
   nothing needs installing.
2. Get the repository at the commit Steve names (branch `refactor-5-landing` of
   github.com/stevejtrettel/choreographies). If you already have a clone, `git fetch` and check out
   that commit.
3. Check these files exist:
   - `slop/prototypes/section/island-grid.ts`
   - `slop/prototypes/section/check-grid.ts`
   - `slop/prototypes/section/frequency.ts`
   - `figures/lib/island-mask.ts`
   - `docs/stable-story/figures/island-fates.png`
   - `src/sections/brake-342.ts`
4. Run every command below from the repository's top folder.

## Step 1: check that this machine reproduces the Mac's numbers

Run alone, with nothing else heavy running:

```bash
node slop/prototypes/section/check-grid.ts
```

It reruns six starts the Mac has already done and compares. It took 9 minutes on the Mac while the Mac
was also busy with 10 other runs; alone it should take a few minutes. The last line must be `PASS`.

- Each torus line shows the three spreads here and on the Mac; they must agree within 0.3.
- The chaotic line must have its last spread above −6.
- The escape line is printed but not judged.

If it says `FAIL`, **do not go on**. Send Steve the whole output.

## Step 2: the run

Count the cores (`sysctl -n hw.ncpu` on a Mac, `nproc` on Linux), and use P = that number minus one
parts. Then, with P filled in:

```bash
P=7
for i in $(seq 0 $((P-1))); do
  node slop/prototypes/section/island-grid.ts $i $P 0.00025 100000 new &
done
wait
```

- `new` makes it skip every start on the 0.0005 grid. Without it, this machine would also redo the
  Mac's work.
- The first line printed should say `h 0.00025: 4867 starts to run (0 already recorded)`. If the
  number is different, stop and tell Steve.
- Results go to `output/section/spread/grid-0.00025/part-<i>.jsonl`, one line per finished start.
- On the Mac, one start takes about 27 seconds alone; with 10 at once, the Mac finished about 7.7
  starts per minute. At a similar speed, 4,867 starts take about 10 hours on 10 cores.
- **Progress:** `cat output/section/spread/grid-0.00025/*.jsonl | wc -l` counts finished starts.
- **Errors:** a start that failed has a line with `"err"`:
  `grep -c '"err"' output/section/spread/grid-0.00025/*.jsonl`.
- **Stopping and resuming:** the run can be stopped at any time (Ctrl-C, or the computer sleeping).
  To resume, run the same commands again: every start already in the output files is skipped. Do not
  delete the output files.
- Keep the computer from sleeping while it runs (on a Mac: `caffeinate -i` in another terminal).

## What to send Steve

When all 4,867 starts are done (or when you stop, saying how many were done):

1. Zip the folder: `zip -r grid-0.00025.zip output/section/spread/grid-0.00025`. Expect roughly
   0.5 GB (about 110 KB per bound start, less for one that escaped).
2. Upload it to Google Drive, wherever Steve asks.
3. Tell Steve, in a few lines:
   - the `check-grid.ts` output;
   - how many starts finished;
   - how many escaped (`grep -c '"escape"' ...`) and how many errors;
   - how long it took, on how many parts.
