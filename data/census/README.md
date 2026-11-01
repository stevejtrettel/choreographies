# The syzygy census of free fall: map data

This folder is what the census pages load:
- `examples/syzygy-orbits/` (`npm run dev`, then `/syzygy-orbits/`): click a
  start on the map and its orbit is integrated live, with its syzygy word
  spelled out;
- `slop/census-viewer/` (`npm run slop`, then `/census-viewer/`): the map with
  a legend and a hover card.

Vite serves the folder at `/census/` (`vite.config.ts`). It is generated, by
`node slop/census-tiles.ts survey:6 swirl:6`, from the raw census runs. Those
runs are about 1.5 GB, so they stay out of the repository, on the machine that
ran them (`output/refine/`).

## What was computed

- **The starts.** Equal masses start at rest at (−½, 0), (½, 0) and (x, y),
  then are moved to the centre-of-mass frame and scaled to energy −1. (x, y)
  ranges over the region x ≥ 0, y > 0, (x + ½)² + y² ≤ 1. A disk of radius
  0.05 around the binary collision (½, 0) is left out.
- **The word.** Each start's syzygy word is the sequence of middle bodies (1,
  2, 3) at its syzygies, up to 25 letters.
- **The integration.** Each start is integrated twice, at tolerances 1e-10
  and 1e-13, with DOP853 and switching Levi-Civita regularization of close
  pairs.
- **Trust.** A letter is kept only while the two runs agree on it, and the
  middle body is clearly decided. That is the gap rule, with a near-miss rule
  for whether a syzygy happens at all (`docs/plans/syzygy-trust.md`).
  - A word trusted to all 25 letters has reason "complete".
  - Otherwise the word stops where trust ended, and the reason says why:
    diverged, disagree, doubtful, escape, time limit, collision or failed.
- **Spending the work.** Starts are placed by boundary refinement
  (`docs/plans/deep-syzygy-census.md` §4, `slop/refine-census.ts`):
  - a coarse grid first;
  - then, round after round, more starts in the grid cells whose corners
    have different words, those whose words split earliest first.

| Run | Window | Coarse spacing | Finest spacing | When |
|---|---|---|---|---|
| `survey` | the whole region | 0.0025 | 0.0000391 (6 levels) | 2026-11-01, 02:55–11:50 UTC, ended on its time budget |
| `swirl` | x 0.17–0.25, y 0.64–0.72 | 0.0005 | 0.0000039 (7 levels) | 2026-11-01, from 16:12 UTC |

`datasets.json` has the number of starts each run contributed.

- **The survey** refined boundaries out to about letter 15–17. Past that the
  whole-triangle map turns blocky. That is why the pages offer at most 17
  letters there, and 20 in the swirl view.
- **This bundle** draws both runs down to zoom 6 only (pixels 5.3e-5), to
  keep the repository small. That is slightly coarser than the survey's
  finest starts, and 14 times coarser than the swirl's. Deeper zooms, built
  without the `:6` caps, stay local.

## Files

- `datasets.json`: per run, its name, window, finest spacing, levels, deepest
  zoom and number of starts.
- `words.json`: `{reasons, words}`. Each word is `[word, reason index,
  starts]`; the reason indexes into `reasons`. A word's letters stop where
  trust ended, unless the reason is "complete".
- `tiles.json`: the tiles that exist, per zoom.
- `tiles/<z>/<x>_<y>.png`: map tiles of 256 × 256 pixels.
  - Zoom z has pixels of side (√3/2) / 256 / 2^z, with the top-left corner
    at (0, √3/2).
  - A pixel is not a colour but a code: red·2^16 + green·2^8 + blue. 0 means
    no start. Otherwise bits 0–17 hold the word index + 1, bits 18–20 the
    refinement level, and bits 21–23 the run (its index in `datasets.json`).
  - A pixel holds the start whose square contains the pixel's centre, the
    finest one, later runs over earlier. So a start at level k fills a square
    of side (coarse spacing) / 2^k, centred on it. Pixels outside the region
    are 0.
- `stats/survey-20.json`: the survey's first 20 letters, from
  `slop/syzygy-word-stats.ts survey`:
  - distinct beginnings by length;
  - factors and minimal missing factors;
  - the words using only two letters;
  - every 20-letter word, with its number of starts.

## Rebuilding

On the machine with the raw runs:

    node slop/census-tiles.ts survey:6 swirl:6
    node slop/syzygy-word-stats.ts survey && cp output/word-stats/survey-20.json data/census/stats/

The tiles come out byte-for-byte the same for the same data. So after more
refinement, a rebuild changes only the tiles whose data changed.
