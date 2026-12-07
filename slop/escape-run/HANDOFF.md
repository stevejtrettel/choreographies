# Hand-off: the 2:3:4 island-A run (for the agent on each machine)

Written 2026-12-06 on Steve's machine. You are running a long, resumable computation on this machine as one share
of several machines. Follow the steps in order. Do not edit any code. If a step fails or a check says FAIL, stop
and report the full output to the person you work for; do not try to fix it.

## What is computed

Escape pictures of the planar three-body problem with masses 2:3:4, started at rest, around a stable island ("island
A"). The picture is a lattice of starts at level 15 (10.2 million points in the window, 0.68 million of them skipped
as known island interior). For every start the run records whether it escapes (and which body), goes chaotic,
stays bound, or lies on a torus, so the final picture can colour: trusted escapes (thin coloured stripes), chaotic
escape, chaotic but bound, and tori. The window is cut into 156 tiles; every machine takes its own tiles, and the
results are files that are sent back and merged on Steve's machine.

Stages, per tile (all in `slop/escape-run/`):

| Stage | Script | What | Cost on 8 threads (Steve's i7-12700KF) |
|---|---|---|---|
| 1 | `island_sweep.jl` | every start to t = 1000; undecided ones rerun to t = 1e4 | sea tile ~3 min, island-edge tile up to ~41 min; all 156 ~16 h |
| 2 | `sweep_free.jl` | chaotic starts run on without the stretch limit to t = 2e4 (escape or bound) | sea tile ~1 min, edge tile ~7 min; all ~4-5 h |
| 3 | `sweep_freq.jl` | frequencies at 2,000 crossings of the starts undecided at t = 1000 (tori vs not) | edge tile ~25 min, sea tile ~2 min; all ~6-8 h |

`run_share.sh` runs stages 1, 2, 3 in order on this machine's tiles. A later stage (kicked copies of the island's
rim) will come as an update to this file.

## 1. Install Julia (version 1.13.4)

Julia is installed with juliaup, the official installer.

Linux, WSL, macOS:

```bash
curl -fsSL https://install.julialang.org | sh -s -- --yes
# open a new shell (or: source ~/.bashrc / source ~/.zshrc), then
juliaup add 1.13.4
juliaup default 1.13.4
julia --version          # must print: julia version 1.13.4
```

Use 1.13.4 exactly: the package versions are pinned for it (`compute/studies/escape/Manifest.toml`).

## 2. Get the code

```bash
git clone https://github.com/stevejtrettel/choreographies.git     # or, in an existing clone: git fetch origin
cd choreographies
git checkout island-run
git log -1 --format=%H                         # must match the commit Steve sends with this file
```

Everything below runs from the repository root (the folder with `compute/`, `slop/`, `src/`).

## 3. Install the Julia packages

```bash
julia --project=compute/studies/escape -e 'using Pkg; Pkg.instantiate(); using Escape, ThreeBody; println("ok")'
```

This downloads and precompiles the packages (a few minutes the first time) and must end with `ok`.

## 4. Check this machine (required, ~2 minutes)

Choose the thread count: the number of physical CPU cores minus one (e.g. 8 cores: 7; Apple M4 with 10 cores: 9).
Then:

```bash
MASSES=2,3,4 julia -t <threads> --project=compute/studies/escape slop/escape-run/check_install.jl
```

It reruns 4,158 starts whose results are stored in `slop/escape-run/sweep-input/check/` and 48 starts of the
TypeScript island render, and prints two lines ending in PASS or FAIL. Both must say PASS. If either says FAIL,
stop and report the whole output. Also report the "ms per start" of test 1: it tells Steve how fast this machine is.

## Before step 5: talk it over with the person you work for

Do not start the long run on your own. First tell the person, in plain words, the points below and agree on each:

1. **What it is.** A long computation for Steve (escape pictures of the three-body problem around a stable island).
   It uses the threads you chose for many hours; the machine can be used lightly meanwhile, but heavy work slows it.
2. **How long.** From the "ms per start" of step 4: Steve's machine (8 threads) measured about 23 ms per start in
   test 1 and needs about 26 h for everything. Estimate this machine's time as 26 h x (this machine's ms per start / 23)
   and say it. Island tiles run first, so the most useful results exist early.
3. **How many machines.** The default is this one machine alone: i = 0, n = 1. If the person wants to use several
   machines, each gets its own number i = 0, 1, ..., n-1 and the same n, and each follows this whole file. Check with
   them before choosing anything other than 0 of 1.
4. **Staying awake.** The machine must not sleep or reboot for updates during the run (see below for how). A reboot
   is not a disaster (the run resumes), but the run must be started again by hand.
5. **Sending results back.** The results are large: about 1.2 GB compressed for all 156 tiles (divided among the
   machines). That is too big for email: agree with the person on a shared link (Google Drive, Dropbox, or similar).
   The machine check output and the ms per start are small and can go by email. Partial results can be sent any
   time Steve asks (step 6 works mid-run).
6. **Changing plans later.** If the person later wants to add machines: stop the run (STOP file, below), then number
   the machines 0..n-1 with the new n; the first machine keeps its `sweep-15` folder, and every machine runs
   `run_share.sh i n`. Tiles already in a machine's folder are never recomputed. Tell the person this is possible.

Then start step 5, and report to the person: the command you started, the expected finish time, and how to check
progress (below).

## 5. Run this machine's share

With this machine's number i and the number of machines n agreed above (one machine: 0 1):

```bash
bash slop/escape-run/run_share.sh <i> <n> <threads>
```

Run it so that it survives closing the terminal:

- Linux / WSL: inside `tmux` (or `nohup bash slop/escape-run/run_share.sh <i> <n> <threads> > share.log 2>&1 &`).
- macOS: the same, and prevent sleep: `caffeinate -i bash slop/escape-run/run_share.sh <i> <n> <threads>`.
- WSL: Windows must not sleep while it runs (Windows power settings), or the run pauses.

It takes many hours (about 26 h of 8-thread time divided among the machines; slower machines take longer).

### Progress

- `output/escape-engine/runs/masses-2-3-4/sweep-15/log.txt`: one line per tile and stage, with times.
- Done tiles: `ls output/escape-engine/runs/masses-2-3-4/sweep-15/tile-*-t1e4.txt | wc -l` (stage 1),
  `...-free.txt` (stage 2), `...-freq.txt` (stage 3).

### Stop, restart, crash

- Stop: `touch output/escape-engine/runs/sweep-STOP`. The run stops at the end of the current tile's step.
- Go on: `rm output/escape-engine/runs/sweep-STOP`, then run the same `run_share.sh` command again.
- After a crash, a reboot or a killed process: run the same command again. Every file resumes where it stopped
  (a line cut off by the interruption is dropped and that start reruns).
- Never delete or edit files in `sweep-15/` while a run is going.

## 6. Send the results back

When `run_share.sh` prints "all stages finished" (or whenever Steve asks for partial results):

```bash
cd output/escape-engine/runs/masses-2-3-4
tar czf sweep-15-share-<i>-of-<n>.tar.gz sweep-15
```

Send that file to Steve through the shared link agreed with the person (it holds this machine's tile files and its
log; about 1.2 GB compressed for all tiles, divided among the machines: too big for email). Also send the output of
step 4.

## Files this run writes (all under `output/escape-engine/runs/masses-2-3-4/sweep-15/`)

| File | Content |
|---|---|
| `tile-<k>.txt` | stage 1, t = 1000: one line per start (`L a b outcome body t status ... sideways ... seconds`) |
| `tile-<k>-t1e4.txt` | stage 1, the starts undecided at t = 1000, rerun to t = 1e4 |
| `tile-<k>-skipped.txt` | the starts not computed (island interior), `a b` at level 15 |
| `tile-<k>-free.txt` | stage 2, chaotic starts run on without the stretch limit to t = 2e4 |
| `tile-<k>-freq.txt` | stage 3, frequencies: `L a b crossings t status nuIn nuTr ampIn ampTr diffusion minSpeed ...` |
| `log.txt` | one line per tile and stage |

Each result file's first line records the settings it was made with; a run refuses to append to a file made with
other settings.

## Reference

- Inputs (in git): `slop/escape-run/sweep-input/2-3-4-island-A/plan.txt` (the 156 tiles in run order, level-15
  bounds) and `skip13.txt` (the level-13 cells of the island interior that are skipped), made by `plan_sweep.py`
  from Steve's level-13 map.
- Why each choice was made, with the measurements: `docs/plans/escape-engine-brief.md`, 2026-12-06.
