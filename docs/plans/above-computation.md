# Plan: the layer above computation (draft, 2026-12-03)

**Status: draft for Steve.** Sections 1–3 are measured. Section 4 (requirements) is to be confirmed.
Sections 5–7 are proposals; none is adopted, and §6 lists what must be tried before any is.

The two libraries compute one orbit well. This plan is about what sits on top of them:

1. What directs computation: how a run of many orbits is described and started.
2. Running things overnight.
3. Testing small conjectures.
4. Taking the results and cleaning, sorting, compressing and drawing them.

It is written the way `compute/README.md` was: what the records show, then requirements, then pieces.

## 1. What exists today

Six programs already do this work. Five are TypeScript in `slop/` and `figures/`; one is Julia.
Measured 2026-12-03 on this laptop (10 cores) unless a record is cited.

| Program | One start gives | Starts chosen by | Raw result | Resumes | Time budget | Rate |
|---|---|---|---|---|---|---|
| Census: `slop/census-core.ts`, `refine-census.ts`, `refine-store.ts` | syzygy word ≤ 25 letters, and why trust ended | a lattice refined where neighbours' words differ, in rounds | JSON lines, 72 bytes a start | yes | yes | 5.4 ms a start a core (tiny run, 15 079 starts). Record: 13.9 million starts in 8 h 55 min, 432 a second |
| Decay map: `slop/decay-map.ts` | which body escapes, and when | a grid in a window | one JSON at the end, 9.8 bytes a start | no | no | 78 ms a start a core (6 171 starts in 48 s) |
| Section survey, 3:4:2: `slop/prototypes/section/survey.ts` | every crossing of the section, two frequencies, a chaos indicator | a fixed list (a line, a grid, a finer grid, named points) | JSON lines, and one binary file of crossings per orbit | yes | yes | test size: 62 starts × 500 crossings, 20 s of CPU |
| Section survey, figure eight: `slop/prototypes/eight-section/survey.ts` | the same | a fixed list | the same | yes | yes | test size: 79 starts × 3 000 passages, 6.6 s of CPU |
| Syzygy map: `figures/compute-syzygy-map.ts` | the collinear shape of the first 8 syzygies | a grid | PNG, 16 bits a value | no | no | record: 307 105 starts in 75 s on 4 cores |
| Escape (Julia): `compute/studies/escape/src/runner.jl` | outcome, body, time, stretch, derivatives: 21 to 25 columns | lattice names, subdivided by `refine.jl` | text, a settings line then one line a start | yes | no | record: 2.2 million starts in 43 min on 18 threads |

Three more programs make data from data, with no integration: `slop/census-tiles.ts` (raw census → map
tiles), `slop/art-curves.ts` (tiles → boundary curves), `slop/syzygy-word-stats.ts` (raw census → which
words occur).

Small questions are answered today by one-off scripts of 50 to 220 lines. They are of two kinds:
- a question of data already collected: `syzygy-word-stats.ts`, `figures/cylinder-counts.ts`;
- a small new computation: `slop/pick-close.ts` (1 500 random starts, keep the closest encounters),
  `slop/brake-search.ts`, `slop/escape-checks.ts`, `slop/check-ics.ts`.

## 2. What was run to check it (2026-12-03)

- **All four TypeScript collectors run on today's library**, after this session's four fixes: a tiny
  census (15 079 starts, 4 rounds, stopped by its budget, resumable), the decay map of the island, and
  both section surveys at test size.
- **The published census reproduces.** 2 100 starts sampled from the committed tiles, 300 at each
  refinement level, recomputed with `censusStart`: 2 100 of 2 100 give the same word and the same
  reason. With every start shifted by 2e-5 as a control, words differ.
- **The published decay map reproduces bit for bit.** `data/decay/island-342.json` recomputed with its
  recorded command: 6 171 of 6 171 starts give the same body and the same time, to the last digit.

So the science inside the collectors is a sound starting point, and the published data does not need
recomputing.

## 3. Findings

1. **One skeleton, written five times.** Every collector is: a set of starts, one measurement a start,
   a pool of workers, a file. The pool, the file handling and the command line are written separately
   in each: about 560 lines in all (census 186, decay map 131, the two surveys 90 each, syzygy map 60).
   Three of the five resume, three take a time budget, three report status.
2. **Sampling is tied to one measurement.** Refinement where neighbours differ is 134 lines inside
   `refine-census.ts`, and it knows about words. The Julia escape study has its own (`refine.jl`, 179
   lines). The decay map and the syzygy map have only uniform grids.
3. **A result can depend on the clock.** The census marks a start "failed" after 60 s of wall time
   (`--max-seconds`). In my run no start came near it (the whole first round took 21 s). Whether any
   of the 16.1 million published starts hit it is not recorded.
4. **The pool idles on small runs.** In the tiny census the 8 workers were busy 23% of the time: work
   is handed out in jobs of 1 000 starts, so a small round feeds few workers. At the survey's 50 000
   starts a round this does not matter; for a conjecture-sized run it does.
5. **Collecting, packing and drawing are mixed.** `decay-map.ts` is 390 lines, of which 63 measure one
   start and 146 draw pictures and write HTML. Each survey has its own `pack` command.
6. **Formats are read twice and tested nowhere.** The census tiles are decoded in `viz/census-tiles.ts`
   and again in `figures/lib/census.ts`. PNG is encoded in three places (`slop/png.ts`,
   `figures/lib/png.ts`, and inline in `census-tiles.ts`). No test checks a writer against a reader.
7. **A raw file does not say what made it.** The census has a `config.json` with its settings, the
   decay map and the Julia file carry theirs, and none records the version of the code. The data sits
   on several computers, so the file itself is the only place this can be kept.
8. **Sizes.** Raw census: 72 bytes a start, about 1.5 GB for the two published runs. Packed as tiles
   down to zoom 6: 39 MB, 2.4 bytes a start.

## 4. Requirements (to be confirmed by Steve)

| | Requirement | From |
|---|---|---|
| A1 | **A run is three things:** a set of starts, one measurement applied to each, and settings. | all six programs (§1) |
| A2 | **Overnight:** stops and resumes exactly, takes a time budget, shows its progress, uses every core, and one slow start does not hold up the rest. | the survey ran 8 h 55 min and ended on its budget; two collectors cannot do this |
| A3 | **A result does not depend on the machine or the clock.** A start is given up on by a count of steps, not seconds. | finding 3 |
| A4 | **A small run is the same thing as a big one**, started in seconds, with its results in hand as a table to count and filter. This is the tool for conjectures. | findings 4 and the one-off scripts (§1) |
| A5 | **Choosing starts is separate from measuring them:** a grid, a window, a line, a list, or refinement where neighbours differ, usable with any measurement. | finding 2 |
| A6 | **A raw file describes itself:** the measurement, the settings, the code version, the date, the machine. | finding 7 |
| A7 | **Raw results are kept as computed.** Cleaning, sorting and compressing are separate steps that read raw files and write packed ones, and can be run again without integrating anything. | the tiles were rebuilt at different depths from one raw census; the curves are made from the tiles |
| A8 | **Each packed format has one writer and one reader**, tested against each other; pages and figures both use that reader. | finding 6 |
| A9 | **Julia runs fit the same scheme:** the same cleaning and packing steps can read what a Julia run writes. | the Julia runner has the same shape; its packing is Python in `slop/` |

Not required: a central store for data, a database, or scheduling across machines. A run happens on
one computer and its files stay where they are made.

## 5. Proposed pieces

Names are provisional. Each is small; the point is that there is one of each.

| Piece | What it is | Today |
|---|---|---|
| **measurement** | a function from one start to one record, with no files and no workers | inside each collector; the census's is `censusStart` |
| **sampler** | makes the starts: grid, window, line, list, refinement | five separate versions |
| **runner** | starts × measurement → a raw file: the pool, resuming, the budget, the status | five in TypeScript, one in Julia (`run_many`) |
| **raw file** | a header saying what made it, then one record a start | five formats |
| **table** | a raw file, or a run still in memory, as rows to count and filter | rewritten in each one-off script |
| **pack** | raw → what a page loads (tiles, a table of starts, a grid), one writer and one reader per format | `census-tiles.ts`, three `pack` commands, the decay JSON |
| **views** | pages and figures, reading only through the packed readers | `viz/`, `figures/lib/` |

A conjecture test is then a few lines: a sampler, a measurement, the runner, the table. An overnight
run is the same lines with more starts and a budget.

## 6. To be tried before anything is adopted

Each proposal above is a guess until it has been run. In order:

1. **One runner for all four TypeScript collectors.** Try it on the decay map first: the same 6 171
   starts through a single shared runner must give the published file bit for bit, in no more than the
   48 s it takes now. Then the census refinement through the same runner, against the 2 100-start check.
2. **Steps, not seconds.** Replace the 60 s limit by a step limit and count how many census starts
   change their word or reason.
3. **The pool on small runs.** Hand out starts one at a time or in small batches and measure the
   tiny census again: how much of the idle 77% comes back.
4. **Refinement with another measurement.** Drive the decay map with the census's refinement, splitting
   where neighbours escape differently: how many starts does it take to draw the island's edge as
   finely as the uniform grid does?
5. **The raw format.** For a million census records: size on disk and time to read, for JSON lines
   against columns of text against binary columns. Julia must be able to write the winner.

## 7. Decisions for Steve

1. Are A1–A9 the right requirements? What is missing?
2. **Where the pieces live.** The runner needs Node (workers, files), so it cannot go in `src/`, which
   has neither. The layout decision says a new folder needs a new decision. My proposal, untested:
   measurements in `src/` (they are mathematics); samplers, the runner, raw files and packing in a new
   top-level folder; the packed readers where both pages and figures may import them.
3. **Which collector goes first** once the trials are done. I would take the decay map: it is the
   smallest and it reproduces bit for bit, so any mistake shows at once.
4. Whether Julia writing the shared raw format is part of this work or follows it.

## 8. Left over from the library pass

Not part of this plan, and not to be lost: tests for code that has none, input checks in DOP853, an outside check of its step-size controller, and three Julia
decisions (`reading-pass.md` §1 and §7).
