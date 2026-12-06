# Handoff: a high-resolution render of the 2:3:4 island (one night, a borrowed computer)

For the Claude on the borrowed machine. Read this whole file first, then do the steps in order.
Steve is not on this machine; he gets back only what is sent to him (Google Drive), so the
deliverable is a set of files of a sensible size, described at the end.

## What this is

The paper studies three-body **brake orbits**: three bodies dropped from rest. For masses 2, 3, 4
there is a small **island of stability**: starts near one collinear periodic orbit, P, never
escape. Inside the island most orbits lie on invariant tori (quasi-periodic), threaded by thin
resonance zones. The figure colours each start of the island by its **frequency drift** (dark =
torus, bright = resonance or chaos, grey = escaped). The current figure is too coarse for print;
tonight's run makes it finer.

Everything needed is in the repo, already written and tested (2026-12-05, on the Mac it was written on):

- `slop/prototypes/section/survey.ts`: the parallel, resumable survey runner (worker threads,
  one JSON line per finished start in `results.jsonl`). Its header comment documents the render
  passes; its `Summary` interface documents every output field. Notes: `slop/prototypes/section/NOTES.md` §7.
- `sectionRun` (`src/sections/brake-342.ts`, re-exported by `slop/prototypes/section/core.ts`)
  integrates one start; `analyze` (`slop/prototypes/section/frequency.ts`) gives the frequencies
  and the drift.
- Background on the choices below: `docs/plans/island-drift-fine-run.md`.

**Change nothing in the code.** If something does not work, write down what and send that to Steve.

## Setup

Node 24 or later (it runs the `.ts` files directly; the survey needs no `npm install`). Clone the
repo, check out the commit Steve names, and run everything from the repo root.

## Step 1: check that this machine reproduces the old numbers (~1–2 min)

```bash
node slop/prototypes/section/survey.ts check
```

It reruns eleven starts from the Nov 21 survey (the table and the criteria are in `KNOWN` and
`check` in survey.ts), prints the comparison, and ends with PASS or FAIL (exit code 0 or 1). It
compares verdicts, not digits, on the chaotic starts: another machine's last-bit rounding moves a
resonance's frequencies and an escape's crossing (aurora, 2026-12-05: by up to 4e-4, and 44 → 56),
which is chaos, not a fault. **If it
says FAIL, stop** and send Steve its output instead of running. It also prints the speed and an
estimate per pass; that estimate is from the single-thread speed and optimistic (on that Mac a
bound start took 1.8 s alone but ~3.5 s with all cores busy), so trust the run's own "h left" line.

## Step 2: the run

Three passes over the box x ∈ [0.062, 0.090], y ∈ (0, 0.042] (the island plus a margin; the grey
escapes are cheap), coarse to fine, so that whatever time is left there is a complete picture.
2000 crossings per start (calibrated: a start that reads as a torus at 2000 crossings is a torus at
10 000 too). Workers: all cores but one or two (below, `N`).

| pass | spacing | new starts | that Mac, 9 workers |
|---|---|---|---|
| 1 | 1.25e-4 | 75 600 | ~3.5 h |
| 2 | 6.25e-5 (points not in pass 1) | 226 128 | ~10 h |
| 3 | 3.125e-5 (points not in passes 1–2) | 903 840 | ~40 h (a bonus) |

These hours are for the code of da209d6. From 83383dc a start is about 2.7–2.9× faster with
bit-identical results, so a pass run with newer code matches one run with older code; `check`
prints the estimate for the code at hand.

```bash
node slop/prototypes/section/survey.ts run render-pass1 --pass=1 --workers=N --hours=24
```

```bash
node slop/prototypes/section/survey.ts run render-pass2 --pass=2 --workers=N --hours=24
```

```bash
node slop/prototypes/section/survey.ts run render-pass3 --pass=3 --workers=N --hours=24
```

Finish a pass before starting the next. Each writes `output/section/survey/render-pass<p>/`. A run
is resumable: stopped (Ctrl-C, `--hours`, a reboot), the same command line continues where it left
off. `node slop/prototypes/section/survey.ts status render-pass1` says how far a pass got. The
box and spacing are the defaults; the first run of a name fixes its settings in `config.json`.

Pass 1 also saves the crossings of every start with lattice indices i and j both multiples of 8
(~1200 orbits, ~40 MB) in `orbits/`; the other passes save none.

## Several machines on one pass

A pass can be split between machines: each runs the same `run` command line plus its own
`--shard` (every n-th start by id), and one machine merges the others' folders into its own. Split
by speed, e.g. aurora `--shard=0-2/8` and a Mac about 1.7× faster `--shard=3-7/8`:

```bash
node slop/prototypes/section/survey.ts run render-pass2 --pass=2 --workers=N --shard=0-2/8
```

Then, on the machine that collects them, with the other machine's `render-pass2` folder copied
beside its own under another name:

```bash
node slop/prototypes/section/survey.ts merge render-pass2 output/section/survey/render-pass2-aurora
```

`merge` says how many starts are still missing; any machine can rerun its `run` line to fill them.
A machine that finishes early helps a slower one by running that one's shard with `--reverse` in
its own folder (stop it once they meet). Details: the header of survey.ts.

**Watching it**: on the Mac, `node slop/prototypes/section/progress.ts` (or the `island-progress`
entry of `.claude/launch.json`) serves a live page at http://localhost:8765/: per machine, done,
speed and time left, and the island filling in. Each run reports to it with
`--report=http://<the Mac's address>:8765` (the server prints the address); the Mac's own runs show
up from their folders without it. If the Mac is unreachable, the runs go on and send later.

## What to send Steve (Google Drive)

Per finished pass, one zip: `results.jsonl` + `config.json` (+ for pass 1, the `orbits/` folder).
Sizes, roughly: pass 1 ~25 MB of text (zip ~6 MB, plus ~40 MB of orbits), pass 2 ~70 MB (zip ~15 MB),
pass 3 ~280 MB (zip ~60 MB). A partly finished pass is still worth sending: say how far it got.

Also a short `README.txt`: the machine (cores), the output of `check`, which passes finished (and
how far a partial one got, from `status`), the exact command lines, and the repo commit.

Don't push to the repo; the data goes by Drive.
